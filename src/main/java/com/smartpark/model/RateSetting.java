package com.smartpark.model;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "rates")
public class RateSetting {
    @Id
    private String vehicleType;
    private double rate;

    public RateSetting() {}

    public RateSetting(String vehicleType, double rate) {
        this.vehicleType = vehicleType;
        this.rate = rate;
    }

    public String getVehicleType() { return vehicleType; }
    public void setVehicleType(String vehicleType) { this.vehicleType = vehicleType; }

    public double getRate() { return rate; }
    public void setRate(double rate) { this.rate = rate; }
}
