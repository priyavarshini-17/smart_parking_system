package com.smartpark.controller;

import org.springframework.web.bind.annotation.*;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api/auth")
@CrossOrigin(origins = "*")
public class AuthController {

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody Map<String, String> body) {
        String type = body.get("type");
        Map<String, Object> response = new HashMap<>();

        if ("admin".equals(type)) {
            String email = body.get("email");
            String password = body.get("password");
            if ("admin@smartpark.com".equals(email) && "admin123".equals(password)) {
                response.put("success", true);
                response.put("role", "admin");
                response.put("token", "admin-mock-token");
            } else {
                response.put("success", false);
                response.put("message", "Invalid admin credentials");
            }
        } else {
            String identifier = "phone".equals(type) ? body.get("phone") : body.get("email");
            response.put("success", true);
            response.put("message", "OTP sent successfully to " + identifier);
            response.put("otp", "123456");
        }
        return response;
    }

    @PostMapping("/verify-otp")
    public Map<String, Object> verifyOtp(@RequestBody Map<String, String> body) {
        String otp = body.get("otp");
        String identifier = body.get("identifier");
        Map<String, Object> response = new HashMap<>();

        if ("123456".equals(otp) || "1234".equals(otp)) {
            response.put("success", true);
            response.put("role", "user");
            response.put("userId", identifier);
            response.put("token", "user-mock-token-" + identifier);
        } else {
            response.put("success", false);
            response.put("message", "Invalid OTP entered. Please use 123456.");
        }
        return response;
    }
}
