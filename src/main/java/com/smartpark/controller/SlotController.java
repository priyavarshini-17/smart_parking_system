package com.smartpark.controller;

import com.smartpark.model.Slot;
import com.smartpark.repository.SlotRepository;
import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/slots")
@CrossOrigin(origins = "*")
public class SlotController {

    @Autowired
    private SlotRepository slotRepository;

    @PostConstruct
    public void initSlots() {
        if (slotRepository.count() == 0) {
            String[] floors = {"A", "B", "C", "D"};
            String[] types = {"car", "bike", "auto", "heavy"};
            for (int f = 0; f < floors.length; f++) {
                for (int i = 1; i <= 50; i++) {
                    slotRepository.save(new Slot(
                        floors[f] + "-" + i,
                        floors[f],
                        types[f],
                        "available",
                        null
                    ));
                }
            }
        }
    }

    @GetMapping
    public List<Slot> getAllSlots() {
        return slotRepository.findAll();
    }

    @PostMapping("/{id}/toggle-maintenance")
    public Slot toggleMaintenance(@PathVariable String id) {
        Slot slot = slotRepository.findById(id).orElseThrow(() -> new RuntimeException("Slot not found"));
        if ("maintenance".equals(slot.getStatus())) {
            slot.setStatus("available");
        } else if ("available".equals(slot.getStatus())) {
            slot.setStatus("maintenance");
        }
        return slotRepository.save(slot);
    }
}
