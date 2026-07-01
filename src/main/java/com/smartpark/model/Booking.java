package com.smartpark.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "bookings")
public class Booking {
    @Id
    private String id;
    private String userId;
    private String vehicleNo;
    private String vehicleType;
    private String slotId;
    private int duration;
    private double cost;
    private String startTime;
    private String checkInTime;
    private String checkOutTime;
    private String status; // active, completed

    public Booking() {}

    public Booking(String id, String userId, String vehicleNo, String vehicleType, String slotId, int duration, double cost, String startTime, String checkInTime, String checkOutTime, String status) {
        this.id = id;
        this.userId = userId;
        this.vehicleNo = vehicleNo;
        this.vehicleType = vehicleType;
        this.slotId = slotId;
        this.duration = duration;
        this.cost = cost;
        this.startTime = startTime;
        this.checkInTime = checkInTime;
        this.checkOutTime = checkOutTime;
        this.status = status;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getUserId() { return userId; }
    public void setUserId(String userId) { this.userId = userId; }

    public String getVehicleNo() { return vehicleNo; }
    public void setVehicleNo(String vehicleNo) { this.vehicleNo = vehicleNo; }

    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }

    public String getSlotId() { return slotId; }
    public void setSlotId(String slotId) { this.slotId = slotId; }

    public int getDuration() { return duration; }
    public void setDuration(int duration) { this.duration = duration; }

    public double getCost() { return cost; }
    public void setCost(double cost) { this.cost = cost; }

    public String getStartTime() { return startTime; }
    public void setStartTime(String startTime) { this.startTime = startTime; }

    public String getCheckInTime() { return checkInTime; }
    public void setCheckInTime(String checkInTime) { this.checkInTime = checkInTime; }

    public String getCheckOutTime() { return checkOutTime; }
    public void setCheckOutTime(String checkOutTime) { this.checkOutTime = checkOutTime; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
}
