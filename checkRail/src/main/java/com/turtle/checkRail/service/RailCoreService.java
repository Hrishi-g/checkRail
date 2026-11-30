package com.turtle.checkRail.service;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import com.turtle.checkRail.controller.RailCoreController.SearchRequest;
import com.turtle.checkRail.exception.ExternalApiException;
import com.turtle.checkRail.exception.InvalidQueryException;

@Service
public class RailCoreService {

    private final RestClient restClient;

    public RailCoreService(@Qualifier("RailCoreClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public String SearchTrainByNameOrNum(SearchRequest searchRequest) {
        if (searchRequest == null || searchRequest.nameNum() == null || searchRequest.nameNum().trim().length() < 2) {
            throw new InvalidQueryException("Please enter at least 2 characters to search trains.");
        }
        String query = searchRequest.nameNum().trim();
        if (!query.matches("^[A-Za-z0-9\\s\\-]{2,60}$")) {
            throw new InvalidQueryException("Search query may only contain letters, numbers, spaces, and hyphens.");
        }
        return restClient.get()
                .uri("/v1/trains/search?q={nameNum}&limit=100", query)
                .retrieve()
                .onStatus(HttpStatusCode::is5xxServerError, (request, response) -> {
                    throw new ExternalApiException("Upstream search service error: " + response.getStatusCode());
                })
                .body(String.class);
    }
}
