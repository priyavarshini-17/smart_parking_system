package com.smartpark.controller;

import com.smartpark.model.Booking;
import com.smartpark.model.Slot;
import com.smartpark.repository.BookingRepository;
import com.smartpark.repository.SlotRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

@RestController
@RequestMapping("/api/bookings")
@CrossOrigin(origins = "*")
public class BookingController {

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private SlotRepository slotRepository;

    @GetMapping
    public List<Booking> getAllBookings() {
        return bookingRepository.findAll();
    }

    @GetMapping("/user/{userId}")
    public List<Booking> getUserBookings(@PathVariable String userId) {
        return bookingRepository.findByUserId(userId);
    }

    @PostMapping
    public Booking createBooking(@RequestBody Booking booking) {
        Slot slot = slotRepository.findById(booking.getSlotId())
                .orElseThrow(() -> new RuntimeException("Slot not found"));
        
        if (!"available".equals(slot.getStatus())) {
            throw new RuntimeException("Slot is not available");
        }

        booking.setStatus("active");
        Booking savedBooking = bookingRepository.save(booking);

        slot.setStatus("reserved");
        slot.setBookingId(savedBooking.getId());
        slotRepository.save(slot);

        return savedBooking;
    }

    @PostMapping("/{id}/checkin")
    public Booking checkIn(@PathVariable String id) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Booking not found"));
        
        Slot slot = slotRepository.findById(booking.getSlotId())
                .orElseThrow(() -> new RuntimeException("Slot not found"));

        String now = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd-MM-yyyy HH:mm"));
        booking.setCheckInTime(now);
        bookingRepository.save(booking);

        slot.setStatus("occupied");
        slotRepository.save(slot);

        return booking;
    }

    @PostMapping("/{id}/checkout")
    public Booking checkOut(@PathVariable String id) {
        Booking booking = bookingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Booking not found"));

        Slot slot = slotRepository.findById(booking.getSlotId())
                .orElseThrow(() -> new RuntimeException("Slot not found"));

        String now = LocalDateTime.now().format(DateTimeFormatter.ofPattern("dd-MM-yyyy HH:mm"));
        booking.setCheckOutTime(now);
        booking.setStatus("completed");
        Booking savedBooking = bookingRepository.save(booking);

        slot.setStatus("available");
        slot.setBookingId(null);
        slotRepository.save(slot);

        return savedBooking;
    }
}
