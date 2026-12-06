package com.apollo.vehicle.controller;

import com.apollo.vehicle.repository.VehicleRepository;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {

    private final VehicleRepository repository;

    public HealthController(VehicleRepository repository) {
        this.repository = repository;
    }

    @GetMapping("/health")
    public Map<String, String> health() {
        repository.ping();
        return Map.of("status", "UP", "database", "H2");
    }
}
