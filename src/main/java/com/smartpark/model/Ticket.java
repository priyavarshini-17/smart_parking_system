package com.smartpark.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "tickets")
public class Ticket {
    @Id
    private String id;
    private String userId;
    private String category;
    private String subject;
    private String description;
    private String status; // open, resolved
    private String createdAt;
    private String reply;

    public Ticket() {}

    public Ticket(String id, String userId, String category, String subject, String description, String status, String createdAt, String reply) {
        this.id = id;
        this.userId = userId;
        this.category = category;
        this.subject = subject;
        this.description = description;
        this.status = status;
        this.createdAt = createdAt;
        this.reply = reply;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getSubject() { return subject; }
    public void setSubject(String subject) { this.subject = subject; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getCreatedAt() { return createdAt; }
    public void setCreatedAt(String createdAt) { this.createdAt = createdAt; }

    public String getReply() { return reply; }
    public void setReply(String reply) { this.reply = reply; }
}
