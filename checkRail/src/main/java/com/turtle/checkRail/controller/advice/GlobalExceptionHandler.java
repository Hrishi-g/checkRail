package com.turtle.checkRail.controller.advice;

import com.turtle.checkRail.dto.response.ApiErrorResponse;
import com.turtle.checkRail.exception.ExternalApiException;
import com.turtle.checkRail.exception.InvalidQueryException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.HttpServerErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(InvalidQueryException.class)
    public ResponseEntity<ApiErrorResponse> handleInvalidQuery(InvalidQueryException ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("INVALID_QUERY", ex.getMessage()));
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<ApiErrorResponse> handleBadRequest(Exception ex) {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .body(new ApiErrorResponse("INVALID_REQUEST", "Invalid or malformed request payload."));
    }

    @ExceptionHandler(HttpClientErrorException.class)
    public ResponseEntity<?> handleUpstreamClientError(HttpClientErrorException ex) {
        String body = ex.getResponseBodyAsString();
        if (body != null && body.trim().startsWith("{")) {
            return ResponseEntity.status(ex.getStatusCode())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body);
        }
        String message = ex.getStatusCode() == HttpStatus.TOO_MANY_REQUESTS
                ? "Too many requests to railway service. Please try again shortly."
                : "Requested railway record was not found or is invalid.";
        return ResponseEntity.status(ex.getStatusCode())
                .body(new ApiErrorResponse("UPSTREAM_CLIENT_ERROR", message));
    }

    @ExceptionHandler({HttpServerErrorException.class, ExternalApiException.class})
    public ResponseEntity<ApiErrorResponse> handleExternalApi(Exception ex) {
        log.warn("Upstream railway API error: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(new ApiErrorResponse(
                        "UPSTREAM_ERROR",
                        "Railway service is temporarily unavailable. Please try again shortly."
                ));
    }

    @ExceptionHandler(ResourceAccessException.class)
    public ResponseEntity<ApiErrorResponse> handleUpstreamTimeout(ResourceAccessException ex) {
        log.warn("Upstream railway API timeout/unreachable: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.GATEWAY_TIMEOUT)
                .body(new ApiErrorResponse(
                        "UPSTREAM_TIMEOUT",
                        "Railway service took too long to respond. Please try again."
                ));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> handleNotFound(NoResourceFoundException ex) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiErrorResponse("NOT_FOUND", "Endpoint not found."));
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> handleGeneral(Exception ex) {
        log.error("Unhandled server error", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ApiErrorResponse(
                        "INTERNAL_SERVER_ERROR",
                        "Something went wrong on our server. Please try again."
                ));
    }
}
