package com.smartpark.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "slots")
public class Slot {
    @Id
    private String id;
    private String floor;
    private String type; // car, bike, auto, heavy
    private String status; // available, occupied, maintenance, reserved
    private String bookingId;

    public Slot() {}

    public Slot(String id, String floor, String type, String status, String bookingId) {
        this.id = id;
        this.floor = floor;
        this.type = type;
        this.status = status;
        this.bookingId = bookingId;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getFloor() { return floor; }
    public void setFloor(String floor) { this.floor = floor; }

    public String getType() { return type; }
    public void setType(String type) { this.type = type; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getBookingId() { return bookingId; }
    public void setBookingId(String bookingId) { this.bookingId = bookingId; }
}
