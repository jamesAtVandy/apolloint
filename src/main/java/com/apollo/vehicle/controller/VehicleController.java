package com.apollo.vehicle.controller;

import com.apollo.vehicle.dto.VehicleRequest;
import com.apollo.vehicle.dto.VehicleResponse;
import com.apollo.vehicle.service.VehicleService;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Thin HTTP boundary for /vehicle CRUD routes.
 * Add query parameters (e.g. filtering/pagination) or new endpoints (e.g. PATCH, stats) here,
 * keeping business rules in VehicleService and SQL in VehicleRepository.
 */
@RestController
@RequestMapping("/vehicle")
public class VehicleController {

    private final VehicleService service;

    public VehicleController(VehicleService service) {
        this.service = service;
    }

    @GetMapping
    public List<VehicleResponse> list() {
        return service.getAllVehicles();
    }

    /** Returns 201 Created with a Location header pointing to the canonical uppercase VIN. */
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<VehicleResponse> create(@Valid @RequestBody VehicleRequest request) {
        VehicleResponse created = service.createVehicle(request);
        return ResponseEntity.created(URI.create("/vehicle/" + created.vin())).body(created);
    }

    @GetMapping("/{vin}")
    public VehicleResponse get(@PathVariable String vin) {
        return service.getVehicleByVin(vin);
    }

    @PutMapping(path = "/{vin}", consumes = MediaType.APPLICATION_JSON_VALUE)
    public VehicleResponse update(@PathVariable String vin, @Valid @RequestBody VehicleRequest request) {
        return service.updateVehicle(vin, request);
    }

    /** Returns 204 No Content with an empty body on successful deletion. */
    @DeleteMapping("/{vin}")
    public ResponseEntity<Void> delete(@PathVariable String vin) {
        service.deleteVehicle(vin);
        return ResponseEntity.noContent().build();
    }
}
