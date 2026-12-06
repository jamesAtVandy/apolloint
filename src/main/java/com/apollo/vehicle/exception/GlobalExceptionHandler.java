package com.apollo.vehicle.exception;

import com.apollo.vehicle.dto.ApiErrorResponse;
import com.apollo.vehicle.dto.ApiErrorResponse.FieldValidationError;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.exc.InputCoercionException;
import tools.jackson.databind.exc.MismatchedInputException;

/**
 * Centralizes HTTP error mapping across the API:
 * - 400 Bad Request: unreadable JSON syntax, empty/non-object body, or wrong Content-Type
 * - 422 Unprocessable Entity: valid JSON object with missing, malformed, or invalid attribute values
 * - 404 Not Found: unknown VIN or unmapped route
 * - 405 Method Not Allowed / 406 Not Acceptable: unsupported HTTP method or Accept header
 * - 409 Conflict: duplicate VIN (case-insensitive) on create or rename
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final int STATUS_UNPROCESSABLE_ENTITY = 422;

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ApiErrorResponse> handleUnreadableMessage(
            HttpMessageNotReadableException ex,
            HttpServletRequest request
    ) {
        Throwable cause = ex.getCause();
        // If Jackson parsed a JSON object and failed on a specific field type/format/range, return 422 per spec.
        if ((cause instanceof MismatchedInputException || cause instanceof InputCoercionException)
                && cause instanceof JacksonException jacksonEx
                && !jacksonEx.getPath().isEmpty()) {
            String field = extractFieldPath(jacksonEx.getPath());
            return buildError(
                    STATUS_UNPROCESSABLE_ENTITY,
                    "Unprocessable Entity",
                    "Validation failed for vehicle payload",
                    request.getRequestURI(),
                    List.of(new FieldValidationError(field, "Malformed value for attribute '" + field + "'"))
            );
        }

        return buildError(
                HttpStatus.BAD_REQUEST.value(),
                "Bad Request",
                "Request body could not be parsed as a valid JSON Vehicle object",
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleUnsupportedMediaType(
            HttpMediaTypeNotSupportedException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.BAD_REQUEST.value(),
                "Bad Request",
                "Content-Type must be application/json",
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> handleValidationFailure(
            MethodArgumentNotValidException ex,
            HttpServletRequest request
    ) {
        List<FieldValidationError> fieldErrors = ex.getBindingResult().getFieldErrors().stream()
                .map(err -> new FieldValidationError(err.getField(), err.getDefaultMessage()))
                .sorted(Comparator.comparing(FieldValidationError::field)
                        .thenComparing(FieldValidationError::message))
                .toList();

        return buildError(
                STATUS_UNPROCESSABLE_ENTITY,
                "Unprocessable Entity",
                "Validation failed for vehicle payload",
                request.getRequestURI(),
                fieldErrors
        );
    }

    @ExceptionHandler(VehicleNotFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNotFound(
            VehicleNotFoundException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.NOT_FOUND.value(),
                "Not Found",
                ex.getMessage(),
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(DuplicateVinException.class)
    public ResponseEntity<ApiErrorResponse> handleDuplicateVin(
            DuplicateVinException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.CONFLICT.value(),
                "Conflict",
                ex.getMessage(),
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> handleMethodNotSupported(
            HttpRequestMethodNotSupportedException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.METHOD_NOT_ALLOWED.value(),
                "Method Not Allowed",
                ex.getMessage(),
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    public ResponseEntity<ApiErrorResponse> handleNotAcceptable(
            HttpMediaTypeNotAcceptableException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.NOT_ACCEPTABLE.value(),
                "Not Acceptable",
                "Requested media type is not supported",
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNoResource(
            NoResourceFoundException ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.NOT_FOUND.value(),
                "Not Found",
                "Resource not found: " + request.getRequestURI(),
                request.getRequestURI(),
                List.of()
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleUnexpected(
            Exception ex,
            HttpServletRequest request
    ) {
        return buildError(
                HttpStatus.INTERNAL_SERVER_ERROR.value(),
                "Internal Server Error",
                "An unexpected internal error occurred",
                request.getRequestURI(),
                List.of()
        );
    }

    private static String extractFieldPath(List<JacksonException.Reference> path) {
        return path.stream()
                .map(ref -> ref.getPropertyName() != null ? ref.getPropertyName() : "[" + ref.getIndex() + "]")
                .collect(Collectors.joining("."));
    }

    private static ResponseEntity<ApiErrorResponse> buildError(
            int status,
            String error,
            String message,
            String path,
            List<FieldValidationError> fieldErrors
    ) {
        ApiErrorResponse body = new ApiErrorResponse(
                Instant.now(),
                status,
                error,
                message,
                path,
                fieldErrors
        );
        return ResponseEntity.status(status).body(body);
    }
}
