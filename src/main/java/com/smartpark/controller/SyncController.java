package com.smartpark.controller;

import com.smartpark.model.Booking;
import com.smartpark.model.RateSetting;
import com.smartpark.model.Slot;
import com.smartpark.model.Ticket;
import com.smartpark.repository.BookingRepository;
import com.smartpark.repository.RateSettingRepository;
import com.smartpark.repository.SlotRepository;
import com.smartpark.repository.TicketRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/sync")
@CrossOrigin(origins = "*")
public class SyncController {

    @Autowired
    private SlotRepository slotRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private TicketRepository ticketRepository;

    @Autowired
    private RateSettingRepository rateSettingRepository;

    @GetMapping
    public Map<String, Object> getData() {
        Map<String, Object> db = new HashMap<>();
        db.put("slots", slotRepository.findAll());
        db.put("bookings", bookingRepository.findAll());
        db.put("tickets", ticketRepository.findAll());

        Map<String, Double> ratesMap = new HashMap<>();
        List<RateSetting> ratesList = rateSettingRepository.findAll();
        for (RateSetting rate : ratesList) {
            ratesMap.put(rate.getVehicleType(), rate.getRate());
        }
        db.put("rates", ratesMap);

        return db;
    }

    @PostMapping
    public Map<String, Object> saveData(@RequestBody Map<String, Object> payload) {
        if (payload.containsKey("slots")) {
            List<Map<String, Object>> slotsRaw = (List<Map<String, Object>>) payload.get("slots");
            for (Map<String, Object> s : slotsRaw) {
                Slot slot = new Slot(
                        (String) s.get("id"),
                        (String) s.get("floor"),
                        (String) s.get("type"),
                        (String) s.get("status"),
                        (String) s.get("bookingId")
                );
                slotRepository.save(slot);
            }
        }

        if (payload.containsKey("bookings")) {
            List<Map<String, Object>> bookingsRaw = (List<Map<String, Object>>) payload.get("bookings");
            for (Map<String, Object> b : bookingsRaw) {
                int duration = 0;
                if (b.get("duration") != null) {
                    duration = ((Number) b.get("duration")).intValue();
                }
                double cost = 0.0;
                if (b.get("cost") != null) {
                    cost = ((Number) b.get("cost")).doubleValue();
                }

                Booking booking = new Booking(
                        (String) b.get("id"),
                        (String) b.get("userId"),
                        (String) b.get("vehicleNo"),
                        (String) b.get("vehicleType"),
                        (String) b.get("slotId"),
                        duration,
                        cost,
                        (String) b.get("startTime"),
                        (String) b.get("checkInTime"),
                        (String) b.get("checkOutTime"),
                        (String) b.get("status")
                );
                bookingRepository.save(booking);
            }
        }

        if (payload.containsKey("tickets")) {
            List<Map<String, Object>> ticketsRaw = (List<Map<String, Object>>) payload.get("tickets");
            for (Map<String, Object> t : ticketsRaw) {
                String category = (String) t.get("category");
                String subject = (String) t.get("title");
                if (subject == null) subject = (String) t.get("subject");
                
                Ticket ticket = new Ticket(
                        (String) t.get("id"),
                        (String) t.get("userId"),
                        category,
                        subject,
                        (String) t.get("description"),
                        (String) t.get("status"),
                        (String) t.get("date"),
                        (String) t.get("reply")
                );
                if (t.containsKey("messages") && t.get("messages") != null) {
                    List<Map<String, String>> messages = (List<Map<String, String>>) t.get("messages");
                    for (Map<String, String> msg : messages) {
                        if ("admin".equals(msg.get("sender"))) {
                            ticket.setReply(msg.get("text"));
                            ticket.setStatus("resolved");
                        }
                    }
                }
                ticketRepository.save(ticket);
            }
        }

        if (payload.containsKey("rates")) {
            Map<String, Object> ratesRaw = (Map<String, Object>) payload.get("rates");
            for (Map.Entry<String, Object> entry : ratesRaw.entrySet()) {
                double rate = ((Number) entry.getValue()).doubleValue();
                rateSettingRepository.save(new RateSetting(entry.getKey(), rate));
            }
        }

        return getData();
    }
}
