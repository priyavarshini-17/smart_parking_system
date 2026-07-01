package com.smartpark.controller;

import com.smartpark.model.Ticket;
import com.smartpark.repository.TicketRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/tickets")
@CrossOrigin(origins = "*")
public class TicketController {

    @Autowired
    private TicketRepository ticketRepository;

    @GetMapping
    public List<Ticket> getAllTickets() {
        return ticketRepository.findAll();
    }

    @GetMapping("/user/{userId}")
    public List<Ticket> getUserTickets(@PathVariable String userId) {
        return ticketRepository.findByUserId(userId);
    }

    @PostMapping
    public Ticket createTicket(@RequestBody Ticket ticket) {
        ticket.setStatus("open");
        ticket.setReply(null);
        return ticketRepository.save(ticket);
    }

    @PutMapping("/{id}/reply")
    public Ticket replyTicket(@PathVariable String id, @RequestBody Map<String, String> body) {
        Ticket ticket = ticketRepository.findById(id).orElseThrow(() -> new RuntimeException("Ticket not found"));
        ticket.setReply(body.get("reply"));
        ticket.setStatus("resolved");
        return ticketRepository.save(ticket);
    }
}
