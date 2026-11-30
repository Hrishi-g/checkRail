package com.turtle.checkRail.controller;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.turtle.checkRail.service.RailCoreService;

@RestController
@RequestMapping("/api")
public class RailCoreController {

    private final RailCoreService railCoreService;

    public RailCoreController(RailCoreService railCoreService) {
        this.railCoreService = railCoreService;
    }

    public record SearchRequest(String nameNum) {}

    @PostMapping("/search")
    public ResponseEntity<String> SearchTrainByNameOrNum(@RequestBody SearchRequest request) {
        // String query = request != null && request.nameNum() != null ? request.nameNum().trim() : "";
        String result = railCoreService.SearchTrainByNameOrNum(request);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .body(result);
    }
}
