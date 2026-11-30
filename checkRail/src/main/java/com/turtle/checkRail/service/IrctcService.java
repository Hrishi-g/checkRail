package com.turtle.checkRail.service;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import com.turtle.checkRail.controller.IrctcController.LiveTrainRequest;
import com.turtle.checkRail.controller.IrctcController.PnrCheck;
import com.turtle.checkRail.controller.IrctcController.TrainBetweenStn;
import com.turtle.checkRail.exception.ExternalApiException;
import com.turtle.checkRail.exception.InvalidQueryException;

import java.time.LocalDate;

@Service
public class IrctcService {

    private final RestClient restClient;

    public IrctcService(@Qualifier("IrctcClient") RestClient restClient) {
        this.restClient = restClient;
    }

    public String getLiveStatus(LiveTrainRequest liveTrainRequest) {
        if (liveTrainRequest == null || liveTrainRequest.trainNumber() == null || liveTrainRequest.trainNumber().isBlank()) {
            throw new InvalidQueryException("Train number is required.");
        }
        String trainNumber = liveTrainRequest.trainNumber().trim();
        if (!trainNumber.matches("^[A-Za-z0-9]{1,10}$")) {
            throw new InvalidQueryException("Train number must be alphanumeric (1-10 characters).");
        }
        String date = (liveTrainRequest.date() != null && !liveTrainRequest.date().isBlank())
                ? liveTrainRequest.date().trim()
                : LocalDate.now().toString();
        if (!date.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            throw new InvalidQueryException("Date must be in YYYY-MM-DD format.");
        }

        return restClient.get()
                .uri("api/v1/live/{trainNumber}?date={date}", trainNumber, date)
                .retrieve()
                .onStatus(HttpStatusCode::is5xxServerError, (request, response) -> {
                    throw new ExternalApiException("Upstream live status error: " + response.getStatusCode());
                })
                .body(String.class);
    }

    public String getTrainBetweenStn(TrainBetweenStn trainBetweenStn) {
        if (trainBetweenStn == null
                || trainBetweenStn.srcStnCd() == null || trainBetweenStn.srcStnCd().isBlank()
                || trainBetweenStn.dstnStnCd() == null || trainBetweenStn.dstnStnCd().isBlank()) {
            throw new InvalidQueryException("Both source and destination station codes are required.");
        }
        String src = trainBetweenStn.srcStnCd().trim().toUpperCase();
        String dst = trainBetweenStn.dstnStnCd().trim().toUpperCase();
        if (!src.matches("^[A-Z0-9-]{1,10}$") || !dst.matches("^[A-Z0-9-]{1,10}$")) {
            throw new InvalidQueryException("Station codes must be alphanumeric (1-10 characters).");
        }
        String date = (trainBetweenStn.date() != null && !trainBetweenStn.date().isBlank())
                ? trainBetweenStn.date().trim()
                : LocalDate.now().toString();
        if (!date.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            throw new InvalidQueryException("Date must be in YYYY-MM-DD format.");
        }

        return restClient.get()
                .uri("api/v1/trains/search?from={srcStnCd}&to={dstnStnCd}&date={date}",
                        src,
                        dst,
                        date)
                .retrieve()
                .onStatus(HttpStatusCode::is5xxServerError, (request, response) -> {
                    throw new ExternalApiException("Upstream train search error: " + response.getStatusCode());
                })
                .body(String.class);
    }

    public String checkPnr(PnrCheck pnrCheck) {
        if (pnrCheck == null || pnrCheck.pnrNo() == null || !pnrCheck.pnrNo().trim().matches("\\d{10}")) {
            throw new InvalidQueryException("A valid 10-digit PNR number is required.");
        }
        return restClient.get()
                .uri("api/v1/pnr/{pnr}", pnrCheck.pnrNo().trim())
                .retrieve()
                .onStatus(HttpStatusCode::is5xxServerError, (request, response) -> {
                    throw new ExternalApiException("Upstream PNR service error: " + response.getStatusCode());
                })
                .body(String.class);
    }
}
