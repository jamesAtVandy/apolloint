package com.apollo.vehicle.config;

import com.apollo.vehicle.dto.VehicleRequest;
import java.io.IOException;
import java.util.Map;
import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.ResolvableType;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.http.converter.json.JacksonJsonHttpMessageConverter;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.cfg.CoercionAction;
import tools.jackson.databind.cfg.CoercionInputShape;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.type.LogicalType;

/**
 * Hardens JSON deserialization for VehicleRequest so type errors inside a valid JSON object map to 422
 * while broken syntax, trailing tokens, or non-object roots map to 400.
 */
@Configuration
public class VehicleJsonConfiguration {

    @Bean
    JsonMapperBuilderCustomizer strictStrings() {
        // Jackson's scalar coercion switch covers numeric targets. String targets have their own rules.
        return builder -> builder.withCoercionConfig(LogicalType.Textual, rules -> {
            rules.setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail);
            rules.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail);
            rules.setCoercion(CoercionInputShape.Float, CoercionAction.Fail);
        });
    }

    @Bean
    JacksonJsonHttpMessageConverter vehicleJsonConverter(JsonMapper mapper) {
        return new JacksonJsonHttpMessageConverter(mapper) {
            @Override
            public Object read(ResolvableType type, HttpInputMessage input, Map<String, Object> hints)
                    throws IOException {
                if (type.toClass() != VehicleRequest.class) {
                    return super.read(type, input, hints);
                }
                try {
                    // Read the whole document first. A bad attribute followed by broken syntax is still a 400.
                    JsonNode document = mapper.readTree(input.getBody());
                    return mapper.treeToValue(document, VehicleRequest.class);
                } catch (JacksonException exception) {
                    throw new HttpMessageNotReadableException("Invalid vehicle JSON", exception, input);
                }
            }
        };
    }
}
