package com.smartpark.controller;

import com.smartpark.model.RateSetting;
import com.smartpark.repository.RateSettingRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/rates")
@CrossOrigin(origins = "*")
public class RatesController {

    @Autowired
    private RateSettingRepository rateSettingRepository;

    @PostConstruct
    public void initRates() {
        if (rateSettingRepository.count() == 0) {
            rateSettingRepository.save(new RateSetting("car", 50.0));
            rateSettingRepository.save(new RateSetting("bike", 30.0));
            rateSettingRepository.save(new RateSetting("auto", 35.0));
            rateSettingRepository.save(new RateSetting("heavy", 70.0));
        }
    }

    @GetMapping
    public List<RateSetting> getRates() {
        return rateSettingRepository.findAll();
    }

    @PutMapping
    public List<RateSetting> updateRates(@RequestBody List<RateSetting> rates) {
        for (RateSetting rate : rates) {
            rateSettingRepository.save(rate);
        }
        return rateSettingRepository.findAll();
    }
}
