package com.turtle.checkRail.controller;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.turtle.checkRail.service.IrctcService;

@RestController 
@RequestMapping("/api")
public class IrctcController {

    private IrctcService irctcService;

    public IrctcController(IrctcService irctcService){
       this.irctcService = irctcService;
    }

    public record LiveTrainRequest(String trainNumber, String date){}

    @PostMapping("/live/train/running/status")
    public ResponseEntity<String> getLiveStatus(@RequestBody LiveTrainRequest liveTrainRequest) {
        String result = irctcService.getLiveStatus(liveTrainRequest);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
        
                .body(result);
    }
    
    public record TrainBetweenStn(String srcStnCd, String dstnStnCd, String date){}
   
    @PostMapping("/train/between/station")
    public ResponseEntity<String> getTrainBetweenStn(@RequestBody TrainBetweenStn trainBetweenStn) {
        String result = irctcService.getTrainBetweenStn(trainBetweenStn);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
        
                .body(result);
    }

    public record PnrCheck(String pnrNo){}

    @PostMapping("/train/pnr/status")
    public ResponseEntity<String> checkPnr(@RequestBody PnrCheck pnrCheck) {
        String result = irctcService.checkPnr(pnrCheck);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_JSON)
                .body(result);
    }
}