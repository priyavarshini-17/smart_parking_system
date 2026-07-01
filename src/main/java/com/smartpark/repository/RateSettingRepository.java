package com.smartpark.repository;

import com.smartpark.model.RateSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RateSettingRepository extends JpaRepository<RateSetting, String> {
}
