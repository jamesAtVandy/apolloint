package com.apollo.vehicle;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import tools.jackson.databind.ObjectMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class VehicleApiComponentTest {

    @Autowired private MockMvc mvc;
    @Autowired private JdbcTemplate jdbc;
    @Autowired private ObjectMapper json;

    @BeforeEach
    void emptyFleet() {
        jdbc.update("DELETE FROM vehicle");
    }

    private Map<String, Object> vehicle(String vin) {
        return new LinkedHashMap<>(Map.of(
                "vin", vin,
                "manufacturerName", "Honda",
                "description", "Two-door coupe",
                "horsePower", 250,
                "modelName", "Accord",
                "modelYear", 2020,
                "purchasePrice", new BigDecimal("49999.9"),
                "fuelType", "Gasoline"));
    }

    private ResultActions create(Map<String, Object> payload) throws Exception {
        return mvc.perform(post("/vehicle").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(payload)));
    }

    private ResultActions update(String vin, Map<String, Object> payload) throws Exception {
        return mvc.perform(put("/vehicle/{vin}", vin).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(payload)));
    }

    private String createdId(Map<String, Object> payload) throws Exception {
        String body = create(payload).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return json.readTree(body).get("id").asString();
    }

    @Test
    void listStartsEmptyAndSortsByManufacturerThenModelThenVin() throws Exception {
        mvc.perform(get("/vehicle")).andExpect(status().isOk()).andExpect(content().json("[]"));

        create(vehicle("VIN3")).andExpect(status().isCreated());
        Map<String, Object> earlierMake = vehicle("VIN4");
        earlierMake.put("manufacturerName", "BMW");
        create(earlierMake).andExpect(status().isCreated());
        Map<String, Object> laterModel = vehicle("VIN1");
        laterModel.put("modelName", "Civic");
        create(laterModel).andExpect(status().isCreated());
        create(vehicle("VIN2")).andExpect(status().isCreated());

        mvc.perform(get("/vehicle")).andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)))
                .andExpect(jsonPath("$[0].vin").value("VIN4"))
                .andExpect(jsonPath("$[1].vin").value("VIN2"))
                .andExpect(jsonPath("$[2].vin").value("VIN3"))
                .andExpect(jsonPath("$[3].vin").value("VIN1"));
    }

    @Test
    void createReturnsCanonicalLocationUuidAndExactPrice() throws Exception {
        String body = create(vehicle("  vin1  "))
                .andExpect(status().isCreated()).andExpect(header().string("Location", "/vehicle/VIN1"))
                .andExpect(jsonPath("$.vin").value("VIN1"))
                .andExpect(content().string(containsString("\"purchasePrice\":49999.90")))
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(json.readTree(body).get("id").asString());
        assertEquals(id, jdbc.queryForObject("SELECT id FROM vehicle WHERE vin = ?", UUID.class, "VIN1"));
        assertEquals(new BigDecimal("49999.90"),
                jdbc.queryForObject("SELECT purchase_price FROM vehicle WHERE id = ?", BigDecimal.class, id));
        assertEquals("1000", json.writeValueAsString(new BigDecimal("1E+3")));
    }

    @Test
    void duplicateVinsReturnConflictAndKeepOneRow() throws Exception {
        create(vehicle("1hgcm82633a004352")).andExpect(status().isCreated());
        create(vehicle("1HGCM82633A004352")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.status").value(409));
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM vehicle", Integer.class));
    }

    @Test
    void databaseAlsoEnforcesUniquenessForMixedCaseStoredByOtherClients() throws Exception {
        create(vehicle("vin1")).andExpect(status().isCreated());
        jdbc.update("UPDATE vehicle SET vin = 'vin1' WHERE vin = 'VIN1'");

        create(vehicle("VIN1")).andExpect(status().isConflict());
        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM vehicle", Integer.class));
    }

    @Test
    void getFindsVinIgnoringCaseAndReturns404ForMissingVin() throws Exception {
        String id = createdId(vehicle("VIN1"));
        mvc.perform(get("/vehicle/viN1")).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
        mvc.perform(get("/vehicle/missing")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.path").value("/vehicle/missing"));
    }

    @Test
    void updateRenamesVinAndPreservesIdentity() throws Exception {
        String id = createdId(vehicle("VIN1"));
        Map<String, Object> changed = vehicle("vin2");
        changed.put("horsePower", 303);
        changed.put("purchasePrice", new BigDecimal("123.40"));
        update("viN1", changed).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.vin").value("VIN2"))
                .andExpect(jsonPath("$.horsePower").value(303));

        mvc.perform(get("/vehicle/vin1")).andExpect(status().isNotFound());
        mvc.perform(get("/vehicle/vin2")).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.horsePower").value(303))
                .andExpect(content().string(containsString("\"purchasePrice\":123.40")));
    }

    @Test
    void conflictingRenameLeavesBothRecordsIntact() throws Exception {
        String firstId = createdId(vehicle("VIN1"));
        String secondId = createdId(vehicle("VIN2"));
        update("vin1", vehicle("vIn2")).andExpect(status().isConflict());
        mvc.perform(get("/vehicle/vin1")).andExpect(jsonPath("$.id").value(firstId));
        mvc.perform(get("/vehicle/vin2")).andExpect(jsonPath("$.id").value(secondId));
    }

    @Test
    void missingUpdateReturns404() throws Exception {
        update("missing", vehicle("VIN1")).andExpect(status().isNotFound());
    }

    @Test
    void deleteReturnsEmpty204Then404() throws Exception {
        create(vehicle("VIN1")).andExpect(status().isCreated());
        mvc.perform(delete("/vehicle/viN1")).andExpect(status().isNoContent()).andExpect(content().string(""));
        mvc.perform(get("/vehicle/vin1")).andExpect(status().isNotFound());
        mvc.perform(delete("/vehicle/vin1")).andExpect(status().isNotFound());
    }

    @ParameterizedTest
    @ValueSource(strings = {"{bad", "", " ", "[]", "null", "42", "\"hello\"", "{} {}",
            "{\"horsePower\":\"fast\",", "{\"horsePower\":\"fast\"} {}"})
    void unreadableBodiesReturn400(String body) throws Exception {
        mvc.perform(post("/vehicle").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.error").value("Bad Request"));
    }

    @Test
    void wrongContentTypeReturns400() throws Exception {
        mvc.perform(post("/vehicle").contentType(MediaType.TEXT_PLAIN).content("{}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message").value("Content-Type must be application/json"));
    }

    @Test
    void missingAttributesReturnSortedFieldErrors() throws Exception {
        create(Map.of()).andExpect(status().is(422))
                .andExpect(jsonPath("$.errors", hasSize(8)))
                .andExpect(jsonPath("$.errors[0].field").value("description"))
                .andExpect(jsonPath("$.errors[7].field").value("vin"));
    }

    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
            vin | "VIN!@#"
            vin | "ABCDEFGHIJKLMNOPQR"
            manufacturerName | "   "
            description | null
            horsePower | 0
            horsePower | 5001
            horsePower | "fast"
            horsePower | "250"
            horsePower | 250.5
            modelYear | 1885
            modelYear | 2101
            modelYear | 2025.8
            horsePower | 99999999999999999999
            horsePower | true
            vin | true
            purchasePrice | false
            purchasePrice | -1
            purchasePrice | -0.01
            purchasePrice | 100.123
            purchasePrice | 100.120
            purchasePrice | 10000000000
            purchasePrice | {}
            fuelType | []
            modelName | 999
            id | "00000000-0000-0000-0000-000000000001"
            """)
    void invalidAttributeReturns422WithTheFieldName(String field, String valueAsJson) throws Exception {
        Map<String, Object> payload = vehicle("VIN1");
        payload.put(field, json.readTree(valueAsJson));
        create(payload).andExpect(status().is(422)).andExpect(jsonPath("$.error").value("Unprocessable Entity"))
                .andExpect(jsonPath("$.errors[0].field").value(field));
    }

    @Test
    void overMaxLengthTextFieldsReturn422() throws Exception {
        for (Map.Entry<String, Integer> limit : Map.of(
                "manufacturerName", 101,
                "modelName", 101,
                "fuelType", 51,
                "description", 501).entrySet()) {
            Map<String, Object> payload = vehicle("LEN1");
            payload.put(limit.getKey(), "x".repeat(limit.getValue()));
            create(payload).andExpect(status().is(422))
                    .andExpect(jsonPath("$.errors[0].field").value(limit.getKey()));
        }
    }

    @Test
    void boundaryValuesSucceedAtMinAndMaxLimits() throws Exception {
        Map<String, Object> lower = Map.of(
                "vin", "a",
                "manufacturerName", "Benz",
                "description", "Patent-Motorwagen",
                "horsePower", 1,
                "modelName", "No. 1",
                "modelYear", 1886,
                "purchasePrice", new BigDecimal("0"),
                "fuelType", "Gasoline");
        create(lower).andExpect(status().isCreated())
                .andExpect(jsonPath("$.vin").value("A"))
                .andExpect(content().string(containsString("\"purchasePrice\":0.00")));

        Map<String, Object> upper = Map.of(
                "vin", "12345678901234567",
                "manufacturerName", "x".repeat(100),
                "description", "y".repeat(500),
                "horsePower", 5000,
                "modelName", "z".repeat(100),
                "modelYear", 2100,
                "purchasePrice", new BigDecimal("9999999999.99"),
                "fuelType", "f".repeat(50));
        create(upper).andExpect(status().isCreated())
                .andExpect(content().string(containsString("\"purchasePrice\":9999999999.99")));
    }

    @Test
    void sameCaseInsensitiveVinUpdateAndMalformedPutAreHandledCleanly() throws Exception {
        String id = createdId(vehicle("VIN1"));
        Map<String, Object> sameVinDifferentCase = vehicle("vIn1");
        sameVinDifferentCase.put("horsePower", 315);
        update("vin1", sameVinDifferentCase).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.vin").value("VIN1"))
                .andExpect(jsonPath("$.horsePower").value(315));

        mvc.perform(put("/vehicle/{vin}", "VIN1").contentType(MediaType.APPLICATION_JSON).content("{bad"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mvc.perform(put("/vehicle/{vin}", "   ").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(vehicle("VIN1"))))
                .andExpect(status().isNotFound());
    }

    @Test
    void sqlInjectionAndUnicodePayloadsAreSafelyPersisted() throws Exception {
        Map<String, Object> payload = vehicle("SAFE01");
        payload.put("manufacturerName", "Škoda");
        payload.put("description", "Coupé — '; DROP TABLE vehicle; --");
        create(payload).andExpect(status().isCreated())
                .andExpect(jsonPath("$.manufacturerName").value("Škoda"))
                .andExpect(jsonPath("$.description").value("Coupé — '; DROP TABLE vehicle; --"));

        assertEquals(1, jdbc.queryForObject("SELECT COUNT(*) FROM vehicle", Integer.class));
    }

    @Test
    void unsupportedMethodsAndUnknownPathsReturn405And404() throws Exception {
        mvc.perform(patch("/vehicle/VIN1")).andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.status").value(405));
        mvc.perform(delete("/vehicle")).andExpect(status().isMethodNotAllowed())
                .andExpect(jsonPath("$.status").value(405));
        mvc.perform(get("/unknown-route")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404));
    }

    @Test
    void invalidUpdateLeavesExistingVehicleIntact() throws Exception {
        String id = createdId(vehicle("VIN1"));
        Map<String, Object> invalid = vehicle("VIN2");
        invalid.put("horsePower", "fast");
        update("VIN1", invalid).andExpect(status().is(422))
                .andExpect(jsonPath("$.errors[0].field").value("horsePower"));
        mvc.perform(get("/vehicle/VIN1")).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id));
    }

    @Test
    void healthReportsWorkingH2Connection() throws Exception {
        mvc.perform(get("/health")).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP")).andExpect(jsonPath("$.database").value("H2"));
    }
}
