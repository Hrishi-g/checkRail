package com.turtle.checkRail.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import java.time.Duration;

@Configuration
public class RestClientConfig {

    @Value("${app.railcore.base-url}")
    private String railCoreBaseUrl;

    @Value("${app.railcore.api-key}")
    private String railCoreApiKey;

    @Value("${app.irctc.base-url}")
    private String irctcCoreBaseUrl;

    @Value("${app.irctc.api-key}")
    private String irctcCoreApiKey;

    @Bean("RailCoreClient")
    public RestClient RailCoreServiceClient(RestClient.Builder builder) {
        // Configure connection and read timeouts
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));

        return builder
                .baseUrl(railCoreBaseUrl)
                .defaultHeader("X-RailCore-Key",railCoreApiKey)
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    @Bean("IrctcClient")
    public RestClient IrctcCoreServiceClient(RestClient.Builder builder) {
        // Configure connection and read timeouts
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(10));

        return builder
                .baseUrl(irctcCoreBaseUrl)
                .defaultHeader("x-api-key",irctcCoreApiKey)
                .requestFactory(factory)
                .defaultHeader(HttpHeaders.CONTENT_TYPE, MediaType.APPLICATION_JSON_VALUE)
                .defaultHeader(HttpHeaders.ACCEPT, MediaType.APPLICATION_JSON_VALUE)
                .build();
    }
}

