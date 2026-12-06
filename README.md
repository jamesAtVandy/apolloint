# Vehicle Service

A Spring Boot service for registering and maintaining vehicles by VIN. The browser console uses the same six endpoints as a command-line client. Select a vehicle to inspect its record and explore its body, cabin, and powertrain in the 3D garage.

## Run locally

Use a JDK 21 or newer. The Maven Wrapper downloads Maven and the project dependencies on the first run. Spring Boot serves the console, JavaScript, and Three.js from this project. The browser needs WebGL 2 for the interactive garage.

**macOS or Linux**

```sh
./mvnw clean test
./mvnw spring-boot:run
```

**Windows PowerShell**

```powershell
.\mvnw.cmd clean test
.\mvnw.cmd spring-boot:run
```

Open [the fleet console](http://localhost:8080/) in a browser. A fresh database has an empty roster. Use the sample fleet button to register the sample vehicles, or register one using the form. Search by VIN to look up one record on the server. The roster filter searches the list already loaded in the browser. Open the wire log to inspect individual HTTP exchanges.

Stop the server with Ctrl+C. Run it from the same directory next time to reopen the file-backed H2 database in `data/`. Tests use a separate in-memory database. The local [H2 console](http://localhost:8080/h2-console) uses JDBC URL `jdbc:h2:file:./data/vehicles`, user `sa`, and an empty password.

## API

Send JSON with `Content-Type: application/json`. POST and PUT both take all eight fields in the example below. Extra fields, including a client-supplied `id`, produce a 422. Use JSON numbers for horsepower, model year, and price. PUT replaces one full record. To rename its VIN, use the old value in the URL and the new value in the body.

| Method | Path | Successful response |
| --- | --- | --- |
| GET | `/health` | `200` with `{"status":"UP","database":"H2"}` after a database query |
| GET | `/vehicle` | `200` with an array ordered by manufacturer, model, then VIN. An empty fleet returns `[]`. |
| POST | `/vehicle` | `201` with the created record, a server-generated UUID, and a `Location` header |
| GET | `/vehicle/{vin}` | `200` with one record |
| PUT | `/vehicle/{vin}` | `200` with the updated record and its original UUID |
| DELETE | `/vehicle/{vin}` | `204` with an empty body |

### Try a complete lifecycle

The following requests run in order from a POSIX shell. The short VIN is intentional. This service accepts 1–17 alphanumeric characters so clients can use short fleet identifiers as well as standard-length VINs.

```sh
api=http://localhost:8080
vehicle='{"vin":"demo01","manufacturerName":"Porsche","description":"Track coupe","horsePower":518,"modelName":"911 GT3 RS","modelYear":2024,"purchasePrice":249999.90,"fuelType":"Gasoline"}'
updated='{"vin":"TRACK01","manufacturerName":"Porsche","description":"Updated track coupe","horsePower":518,"modelName":"911 GT3 RS","modelYear":2024,"purchasePrice":245000.00,"fuelType":"Gasoline"}'

curl -i "$api/health"
curl -i "$api/vehicle"
curl -i -H 'Content-Type: application/json' --data "$vehicle" "$api/vehicle"
curl -i "$api/vehicle/demo01"
curl -i -X PUT -H 'Content-Type: application/json' --data "$updated" "$api/vehicle/demo01"
curl -i -X DELETE "$api/vehicle/track01"
```

The same endpoints accept PowerShell requests. For example, this creates a vehicle and reads it back using the returned location.

```powershell
$api = 'http://localhost:8080'
$body = @{
    vin = 'DEMO02'
    manufacturerName = 'BMW'
    description = 'Competition sedan'
    horsePower = 503
    modelName = 'M3 Competition'
    modelYear = 2024
    purchasePrice = [decimal]'83595.00'
    fuelType = 'Gasoline'
} | ConvertTo-Json
$created = Invoke-WebRequest -Method Post -Uri "$api/vehicle" -ContentType 'application/json' -Body $body
Invoke-RestMethod -Uri ([uri]::new([uri]$api, [string]$created.Headers.Location))
```

### Validation and errors

| Status | Example |
| --- | --- |
| `400 Bad Request` | Malformed JSON, missing body, array or scalar root, or unsupported content type |
| `422 Unprocessable Entity` | A JSON object has a missing, blank, wrongly typed, or out-of-range field. The response identifies fields in `errors[]`. |
| `404 Not Found` | Lookup, update, or delete targets an unknown VIN or unknown route |
| `405 Method Not Allowed` | Unsupported HTTP method on a valid route (e.g., `PATCH /vehicle/{vin}` or `DELETE /vehicle`) |
| `409 Conflict` | A create or rename would reuse a VIN, including a case-only variant of a different record's VIN |

```sh
# 400: there is no JSON object to bind.
curl -i -H 'Content-Type: application/json' --data '{bad' "$api/vehicle"

# 422: valid JSON object, but horsepower has an invalid type.
curl -i -H 'Content-Type: application/json' --data '{"vin":"DEMO03","manufacturerName":"BMW","description":"Sedan","horsePower":"fast","modelName":"M3","modelYear":2024,"purchasePrice":80000.00,"fuelType":"Gasoline"}' "$api/vehicle"
```

Error responses include `timestamp`, `status`, `error`, `message`, `path`, and `errors`. Each field error contains a `field` and a `message`. Vehicle requests accept horsepower from 1 to 5000, model years from 1886 to 2100, and nonnegative prices with up to 10 integer digits and two fractional digits. The VIN, manufacturer, description, model, and fuel type are required strings.

## Request lifecycle

```mermaid
flowchart TD
    Client["Fleet console or HTTP client"] --> MVC["Spring MVC selects VehicleController route"]
    MVC -->|POST or PUT| Bind["Jackson reads JSON and Bean Validation checks VehicleRequest"]
    Bind -->|Unreadable body or unsupported media type| Bad["400"]
    Bind -->|Invalid attribute| Invalid["422 with field details"]
    Bind -->|Valid request| Controller["VehicleController"]
    MVC -->|GET or DELETE| Controller
    Controller --> Service["VehicleService normalizes VIN and price"]
    Service --> Repo["VehicleRepository runs parameterized SQL with JdbcTemplate"]
    Repo --> DB[("H2 vehicle table")]
    DB -->|Rows or affected row count| Repo
    Repo -->|Result| Service
    Service -->|Missing VIN| Missing["404"]
    DB -->|Unique constraint violation| Duplicate["DuplicateKeyException"]
    Duplicate --> Conflict["Service translates to DuplicateVinException → 409"]
    Service -->|VehicleResponse, list, or empty result| Controller
    Controller -->|200, 201 + Location, or 204| Client
    Client -->|GET /health| Health["HealthController"]
    Health -->|Repository ping runs SELECT 1| DB
```

`VehicleJsonConfiguration` reads the entire JSON document before binding the fields. This lets a syntax error anywhere in the body produce a 400, even when an earlier field has the wrong type. `GlobalExceptionHandler` builds the JSON error response. For a successful create, read `VehicleController`, `VehicleRequest`, `VehicleService.createVehicle`, and `VehicleRepository.insert` in that order. The database constraints are in `src/main/resources/schema.sql`.

## Architecture decisions

1. **Explicit SQL.** The repository owns parameterized statements and a single row mapper. The table, constraints, sort order, and update conditions are visible in SQL. Spring manages the connection and transaction boundaries.
2. **Case-insensitive uniqueness.** The service trims and uppercases VINs with `Locale.ROOT`. H2's unique `VARCHAR_IGNORECASE(17)` column also enforces uniqueness when concurrent requests arrive or when SQL bypasses Java. The service translates a database duplicate-key failure into a conflict.
3. **Error boundaries.** A request with an unreadable representation gets 400. A vehicle object with invalid attributes gets 422. A valid request that conflicts with an existing VIN gets 409. The drawer can use the field names in a 422 response to display each error at its input.
4. **Fixed-point prices.** The API and service use `BigDecimal`. Validation rejects input with more than two fractional digits, the service normalizes accepted prices to scale two, and H2 stores `DECIMAL(12,2)`. A price such as `49999.90` can make the round trip without binary floating-point arithmetic.
5. **Stable identity.** POST generates a UUID for the primary key. The VIN in the URL gives clients a familiar, case-insensitive lookup key. Correcting a VIN changes the route while preserving the vehicle's UUID.

## Maintaining and extending the service

| Concern | Location | Notes |
| --- | --- | --- |
| Schema & DB constraints | `src/main/resources/schema.sql` | Add new columns and `CHECK` constraints here (`H2` initializes on boot) |
| Persistence SQL | `src/main/java/com/apollo/vehicle/repository/VehicleRepository.java` | Update `BASE_SELECT`, `insert`, `updateByVin`, and `mapRow` together |
| Business rules & normalization | `src/main/java/com/apollo/vehicle/service/VehicleService.java` | VIN canonicalization, currency scaling, and `@Transactional` boundaries |
| Input validation | `src/main/java/com/apollo/vehicle/dto/VehicleRequest.java` | Add Jakarta Bean Validation annotations and compact-constructor trimming |
| Output contract | `src/main/java/com/apollo/vehicle/dto/VehicleResponse.java` | Public API response shape (decoupled from internal `Vehicle` record) |
| HTTP routing | `src/main/java/com/apollo/vehicle/controller/VehicleController.java` | Thin REST controller (`GET`, `POST`, `PUT`, `DELETE`) |
| Error mapping | `src/main/java/com/apollo/vehicle/exception/GlobalExceptionHandler.java` | Enforces `400` vs `422` vs `404`/`405`/`409` JSON error envelopes |
| Strict JSON binding | `src/main/java/com/apollo/vehicle/config/VehicleJsonConfiguration.java` | Pre-parses JSON tree before binding and blocks scalar coercion |
| Fleet console UI | `src/main/resources/static/` | Static HTML/CSS/ES modules and locally vendored Three.js (no Node build step) |

## Tests

The test suite runs 62 automated tests via `./mvnw clean test` (or `.\mvnw.cmd clean test`):

* `VehicleServiceTest` (8 unit tests) runs the service against a Mockito repository.
* `VehicleApiComponentTest` (53 component tests) sends requests through MockMvc, Spring MVC, and the real repository into an isolated in-memory H2 database (`src/test/resources/application-test.properties`). It checks CRUD lifecycles, case-insensitive uniqueness, decimal scale round-trips, SQL injection safety, boundary limits, and exact `400`/`404`/`405`/`409`/`422` error responses.
* `VehicleServiceApplicationTests` (1 smoke test) verifies full Spring Boot context startup.

The tests use the Jupiter programming model introduced in JUnit 5. Spring Framework 7's test extension requires Jupiter 6 or higher, so the project uses the Jupiter runtime managed by Spring Boot 4.2. [Spring TestContext documentation](https://docs.spring.io/spring/reference/7.0/testing/testcontext-framework/support-classes.html)
