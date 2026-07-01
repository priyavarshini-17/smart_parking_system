/* ==========================================================================
   STATE MANAGEMENT & STORAGE ENGINE
   ========================================================================== */
const STORAGE_PREFIX = 'smartpark_';

function getStorage(key, defaultVal) {
    const val = localStorage.getItem(STORAGE_PREFIX + key);
    if (!val) return defaultVal;
    try {
        return JSON.parse(val);
    } catch(e) {
        return val;
    }
}

function setStorage(key, val) {
    localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(val));
}

// Initial Database Seeding
const defaultSlots = [];
// Floor A - Cars, Floor B - Bikes, Floor C - Autos, Floor D - Heavy Vehicles
const floorsConfig = {
    'A': { type: 'car', total: 50 },
    'B': { type: 'bike', total: 50 },
    'C': { type: 'auto', total: 50 },
    'D': { type: 'heavy', total: 50 }
};

Object.entries(floorsConfig).forEach(([floor, cfg]) => {
    for (let i = 1; i <= cfg.total; i++) {
        defaultSlots.push({
            id: `${floor}-${i}`,
            floor: floor,
            type: cfg.type,
            status: 'available', // available, occupied, maintenance
            bookingId: null
        });
    }
});

const defaultRates = { car: 50, bike: 30, auto: 35, heavy: 70 };

const defaultTickets = [
    {
        id: 'T-101',
        userId: '9876543210',
        category: 'Access Gate / QR Code',
        title: 'QR code not scanning at Floor A gate',
        description: 'I booked slot A-4, but when I scanned the QR pass at the entrance gate, it gave a scanner error saying ticket invalid.',
        status: 'replied',
        date: new Date(Date.now() - 3600000 * 4).toLocaleString(),
        messages: [
            { sender: 'user', text: 'I booked slot A-4, but when I scanned the QR pass at the entrance gate, it gave a scanner error saying ticket invalid.', time: '4 hours ago' },
            { sender: 'admin', text: 'Hello, we noticed a minor sync latency with gate scanner #2. We have rebooted the gate terminal. Please try scanning it again. If it still fails, use the intercom for manual gate release.', time: '3 hours ago' }
        ]
    }
];

// Initialize State
let db = {
    slots: defaultSlots,
    rates: defaultRates,
    bookings: [],
    tickets: defaultTickets
};

// Database self-healing: Ensure slots array is populated, and all floors (A, B, C, D) have at least 50 slots
const floorsToVerify = ['A', 'B', 'C', 'D'];
const floorTypes = { A: 'car', B: 'bike', C: 'auto', D: 'heavy' };
floorsToVerify.forEach(floor => {
    const currentFloorSlots = db.slots.filter(s => s.floor === floor);
    if (currentFloorSlots.length < 50) {
        for (let i = currentFloorSlots.length + 1; i <= 50; i++) {
            db.slots.push({
                id: `${floor}-${i}`,
                floor: floor,
                type: floorTypes[floor],
                status: 'available',
                bookingId: null
            });
        }
    }
});

// Sync back to Java Spring Boot REST API
async function syncDb() {
    try {
        const response = await fetch('/api/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(db)
        });
        const freshDb = await response.json();
        if (freshDb && freshDb.slots && freshDb.slots.length > 0) {
            db = freshDb;
        }
    } catch (e) {
        console.error("Failed to sync database with Java backend:", e);
    }
}

async function loadDb() {
    try {
        const response = await fetch('/api/sync');
        const freshDb = await response.json();
        if (freshDb && freshDb.slots && freshDb.slots.length > 0) {
            db = freshDb;
        } else {
            // Seed initial data if backend is empty
            await syncDb();
        }
    } catch (e) {
        console.error("Failed to load database from Java backend:", e);
    }
}

/* ==========================================================================
   APPLICATION ROUTER & TAB MANAGER
   ========================================================================== */
let session = {
    user: getStorage('session_user', null),
    role: getStorage('session_role', null) // 'user' or 'admin'
};

// Active layout state trackers
let currentSelectedVehicleType = 'car';
let currentBookingFloor = 'A';
let currentAdminFloor = 'A';
let activeSelectedSlot = null;
let activeTicketId = null;

// Initialize App
window.addEventListener('DOMContentLoaded', () => {
    initTheme();
    lucide.createIcons();
    loadDb().then(() => {
        initAppRouting();
        
        // Auto fill default values if session active
        if (session.user) {
            if (session.role === 'admin') {
                showAdminDashboard();
            } else {
                showUserDashboard();
            }
        }
    });
});

function initAppRouting() {
    // Hide all views first
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    
    if (session.user) {
        if (session.role === 'admin') {
            document.getElementById('view-admin').classList.add('active');
            renderAdminDashboard();
        } else {
            document.getElementById('view-user').classList.add('active');
            renderUserDashboard();
        }
    } else {
        document.getElementById('view-auth').classList.add('active');
        switchAuthTab('user');
    }
    lucide.createIcons();
}

function logout() {
    session.user = null;
    session.role = null;
    setStorage('session_user', null);
    setStorage('session_role', null);
    activeSelectedSlot = null;
    
    // Reset forms
    document.getElementById('user-phone').value = '';
    document.getElementById('user-email').value = '';
    document.getElementById('admin-email').value = '';
    document.getElementById('admin-password').value = '';
    
    showToast('Logged out successfully', 'info');
    initAppRouting();
}

/* ==========================================================================
   AUTHENTICATION LOGIC
   ========================================================================== */
let activeAuthTab = 'user';
let userLoginType = 'phone';
let otpCountdownTimer = null;
let currentSentOtp = null;

function switchAuthTab(role) {
    activeAuthTab = role;
    document.querySelectorAll('.auth-tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.auth-form-content').forEach(frm => frm.classList.remove('active'));

    if (role === 'user') {
        document.getElementById('btn-tab-user').classList.add('active');
        document.getElementById('form-user-auth').classList.add('active');
    } else {
        document.getElementById('btn-tab-admin').classList.add('active');
        document.getElementById('form-admin-auth').classList.add('active');
    }
    lucide.createIcons();
}

function switchUserLoginType(type) {
    userLoginType = type;
    document.querySelectorAll('.sub-toggle-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.login-sub-form').forEach(frm => frm.classList.remove('active'));

    if (type === 'phone') {
        document.getElementById('user-toggle-phone').classList.add('active');
        document.getElementById('login-phone-fields').classList.add('active');
    } else {
        document.getElementById('user-toggle-email').classList.add('active');
        document.getElementById('login-email-fields').classList.add('active');
    }
    lucide.createIcons();
}

// User Mobile OTP Flow
function handlePhoneAuth() {
    const phoneInput = document.getElementById('user-phone');
    const phoneNum = phoneInput.value.trim();
    const otpContainer = document.getElementById('otp-container');
    const btnText = document.getElementById('btn-phone-text');

    if (otpContainer.classList.contains('hide')) {
        // Step 1: Request OTP
        if (!/^\d{10}$/.test(phoneNum)) {
            showToast('Please enter a valid 10-digit mobile number', 'warning');
            return;
        }

        // Simulate sending OTP
        currentSentOtp = "1234";
        showToast('Demo Security Code Sent: 1234', 'success');
        
        otpContainer.classList.remove('hide');
        phoneInput.disabled = true;
        btnText.innerText = "Verify & Access Dashboard";
        
        // Start countdown
        let seconds = 30;
        const timerSpan = document.getElementById('otp-timer');
        timerSpan.innerText = seconds;
        
        clearInterval(otpCountdownTimer);
        otpCountdownTimer = setInterval(() => {
            seconds--;
            timerSpan.innerText = seconds;
            if (seconds <= 0) {
                clearInterval(otpCountdownTimer);
                document.querySelector('.otp-timer-info').innerHTML = `<a href="#" onclick="resendOtp(); return false;" style="color:var(--primary-hover); text-decoration:underline;">Resend Code</a>`;
            }
        }, 1000);

        // Autofocus first digit
        document.getElementById('otp-1').focus();
        setupOtpInputListeners();
    } else {
        // Step 2: Verify OTP
        const otpEntered = 
            document.getElementById('otp-1').value +
            document.getElementById('otp-2').value +
            document.getElementById('otp-3').value +
            document.getElementById('otp-4').value;

        if (otpEntered === currentSentOtp) {
            clearInterval(otpCountdownTimer);
            loginUser(phoneNum);
        } else {
            showToast('Incorrect security code. Try again (Demo is 1234)', 'danger');
            clearOtpFields();
        }
    }
}

function resendOtp() {
    showToast('Demo Security Code Resent: 1234', 'success');
    let seconds = 30;
    const timerInfo = document.querySelector('.otp-timer-info');
    timerInfo.innerHTML = `Resend OTP in <span id="otp-timer">30</span>s`;
    
    clearInterval(otpCountdownTimer);
    otpCountdownTimer = setInterval(() => {
        seconds--;
        const timerSpan = document.getElementById('otp-timer');
        if (timerSpan) timerSpan.innerText = seconds;
        if (seconds <= 0) {
            clearInterval(otpCountdownTimer);
            timerInfo.innerHTML = `<a href="#" onclick="resendOtp(); return false;" style="color:var(--primary-hover); text-decoration:underline;">Resend Code</a>`;
        }
    }, 1000);
}

function setupOtpInputListeners() {
    const digits = document.querySelectorAll('.otp-digit');
    digits.forEach((el, index) => {
        // Automatically sanitize inputs (block spaces and non-digits)
        el.addEventListener('input', () => {
            el.value = el.value.replace(/[^0-9]/g, '');
        });

        el.addEventListener('keyup', (e) => {
            if (e.key >= '0' && e.key <= '9') {
                if (index < digits.length - 1) {
                    digits[index + 1].focus();
                }
            } else if (e.key === 'Backspace') {
                if (index > 0) {
                    digits[index - 1].focus();
                }
            }
        });

        // Support copy-paste by automatically distributing clean digits
        el.addEventListener('paste', (e) => {
            e.preventDefault();
            const pasteData = (e.clipboardData || window.clipboardData).getData('text').trim().replace(/[^0-9]/g, '');
            const chars = pasteData.split('');
            
            digits.forEach((digitInput, idx) => {
                if (chars[idx]) {
                    digitInput.value = chars[idx];
                }
            });
            
            const nextFocusIdx = Math.min(chars.length, digits.length - 1);
            digits[nextFocusIdx].focus();
        });
    });
}

function clearOtpFields() {
    document.getElementById('otp-1').value = '';
    document.getElementById('otp-2').value = '';
    document.getElementById('otp-3').value = '';
    document.getElementById('otp-4').value = '';
    document.getElementById('otp-1').focus();
}

// User Email Access Flow
function handleEmailUserAuth() {
    const email = document.getElementById('user-email').value.trim();
    if (!email || !email.includes('@')) {
        showToast('Please enter a valid email address', 'warning');
        return;
    }
    showToast('Simulation Magic Link Verified!', 'success');
    loginUser(email);
}

function loginUser(userId) {
    session.user = userId;
    session.role = 'user';
    setStorage('session_user', userId);
    setStorage('session_role', 'user');
    
    showToast(`Logged in as ${userId}`, 'success');
    initAppRouting();
}

// Admin Auth Flow
function handleAdminAuth() {
    const email = document.getElementById('admin-email').value.trim();
    const password = document.getElementById('admin-password').value;

    if (email === 'admin@parking.com' && password === 'admin123') {
        session.user = email;
        session.role = 'admin';
        setStorage('session_user', email);
        setStorage('session_role', 'admin');
        
        showToast('Welcome Back, Administrator', 'success');
        initAppRouting();
    } else {
        showToast('Invalid Admin Credentials!', 'danger');
    }
}

/* ==========================================================================
   DATE TIME FORMATTING HELPERS
   ========================================================================== */
function formatDateBeautiful(dateInput) {
    if (!dateInput) return 'N/A';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return dateInput;
    const options = { day: '2-digit', month: 'long', year: 'numeric' };
    return date.toLocaleDateString('en-IN', options);
}

function formatTimeBeautiful(dateInput) {
    if (!dateInput) return 'N/A';
    const date = new Date(dateInput);
    if (isNaN(date.getTime())) return '';
    const options = { hour: '2-digit', minute: '2-digit', hour12: true };
    return date.toLocaleTimeString('en-IN', options);
}

function getSlotActiveStatus(slot) {
    if (slot.status === 'booked') {
        return 'reserved';
    }
    return slot.status;
}

/* ==========================================================================
   USER DASHBOARD INTERACTION
   ========================================================================== */
function showUserDashboard() {
    document.getElementById('user-display-phone').innerText = session.user;
    
    // Set check-in date/time picker default to current local time
    const checkinInput = document.getElementById('booking-checkin');
    if (checkinInput) {
        const now = new Date();
        const localDatetime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
        checkinInput.value = localDatetime;
    }
    
    switchUserTab('book');
}

function renderUserDashboard() {
    showUserDashboard();
}

function switchUserTab(tabName) {
    // Nav Items
    document.querySelectorAll('#view-user .nav-item').forEach(item => item.classList.remove('active'));
    // Tab contents
    document.querySelectorAll('#view-user .dashboard-tab').forEach(tab => tab.classList.remove('active'));

    const btnIndex = tabName === 'book' ? 0 : tabName === 'passes' ? 1 : 2;
    document.querySelectorAll('#view-user .nav-item')[btnIndex].classList.add('active');
    
    const activeTab = document.getElementById(`user-tab-${tabName}`);
    activeTab.classList.add('active');

    // Header Title
    const headerTitle = document.getElementById('user-header-title');
    const headerSub = document.getElementById('user-header-subtitle');
    
    if (tabName === 'book') {
        headerTitle.innerText = "Reserve a Spot";
        headerSub.innerText = "Select vehicle type, enter registration details, and select slot";
        // Re-render slot grid
        activeSelectedSlot = null;
        document.getElementById('display-selected-slot').innerText = "None";
        document.getElementById('btn-submit-booking').disabled = true;
        renderUserSlotsGrid();
    } else if (tabName === 'passes') {
        headerTitle.innerText = "My Digital Parking Passes";
        headerSub.innerText = "Access scannable gate passes and print reservation receipts";
        renderUserPassesList();
    } else if (tabName === 'support') {
        headerTitle.innerText = "Help & Support Desk";
        headerSub.innerText = "File queries or review active chats with parking officials";
        renderUserTicketsList();
    }
    lucide.createIcons();
}

function selectVehicleType(type) {
    currentSelectedVehicleType = type;
    document.querySelectorAll('.vehicle-card').forEach(card => card.classList.remove('active'));
    
    const cardMap = { car: 0, bike: 1, auto: 2, heavy: 3 };
    document.querySelectorAll('.vehicle-card')[cardMap[type]].classList.add('active');
    
    // Auto shift floor selector to match typical vehicle types
    const floorMap = { car: 'A', bike: 'B', auto: 'C', heavy: 'D' };
    changeBookingFloor(floorMap[type]);
}

function changeBookingFloor(floor) {
    currentBookingFloor = floor;
    document.querySelectorAll('.floor-selector .floor-btn').forEach((btn, index) => {
        btn.classList.remove('active');
        const floors = ['A', 'B', 'C', 'D'];
        if (floors[index] === floor) btn.classList.add('active');
    });
    
    // Clear selection
    activeSelectedSlot = null;
    document.getElementById('display-selected-slot').innerText = "None";
    document.getElementById('btn-submit-booking').disabled = true;
    
    renderUserSlotsGrid();
    calculateBookingCost();
}

function calculateBookingCost() {
    const duration = parseInt(document.getElementById('booking-duration').value);
    const hourlyRate = db.rates[currentSelectedVehicleType];
    const total = hourlyRate * duration;
    
    // Calculate check-in and check-out times
    const checkinInput = document.getElementById('booking-checkin');
    let checkinDateStr = 'N/A';
    let checkinTimeStr = 'N/A';
    let checkoutDateStr = 'N/A';
    let checkoutTimeStr = 'N/A';
    
    if (checkinInput && checkinInput.value) {
        const checkinTime = new Date(checkinInput.value);
        const checkoutTime = new Date(checkinTime.getTime() + duration * 60 * 60 * 1000);
        
        checkinDateStr = formatDateBeautiful(checkinTime);
        checkinTimeStr = formatTimeBeautiful(checkinTime);
        checkoutDateStr = formatDateBeautiful(checkoutTime);
        checkoutTimeStr = formatTimeBeautiful(checkoutTime);
    }
    
    // Update labels
    document.getElementById('summary-rate').innerText = `₹${hourlyRate.toFixed(2)}`;
    document.getElementById('summary-duration').innerText = `${duration} ${duration === 1 ? 'Hour' : 'Hours'}`;
    document.getElementById('summary-checkin-date').innerText = checkinDateStr;
    document.getElementById('summary-checkin-time').innerText = checkinTimeStr;
    document.getElementById('summary-checkout-date').innerText = checkoutDateStr;
    document.getElementById('summary-checkout-time').innerText = checkoutTimeStr;
    document.getElementById('summary-total').innerText = `₹${total.toFixed(2)}`;
}

function renderUserSlotsGrid() {
    const gridContainer = document.getElementById('parking-slots-grid');
    gridContainer.innerHTML = '';
    
    // Filter slots by active floor
    const activeSlots = db.slots.filter(s => s.floor === currentBookingFloor);
    
    activeSlots.forEach(slot => {
        const activeStatus = getSlotActiveStatus(slot);
        const slotEl = document.createElement('div');
        slotEl.className = `parking-slot ${activeStatus} ${slot.type}`;
        
        let labelText = "Available";
        if (activeStatus === 'occupied') labelText = "Occupied";
        if (activeStatus === 'reserved') labelText = "Booked";
        if (activeStatus === 'maintenance') labelText = "Blocked";
        
        const iconMap = {
            car: 'car',
            bike: 'bike',
            auto: 'car-front',
            heavy: 'truck'
        };
        const iconName = iconMap[slot.type] || 'car';
        
        slotEl.innerHTML = `
            <div class="slot-indicator-dot ${activeSelectedSlot === slot.id ? 'selected' : activeStatus}"></div>
            <i data-lucide="${iconName}" class="slot-vehicle-icon"></i>
            <span class="slot-id">${slot.id}</span>
            <span class="slot-status-label">${labelText}</span>
        `;
        
        // Handle selection click
        if (activeStatus === 'available') {
            slotEl.addEventListener('click', () => {
                document.querySelectorAll('#parking-slots-grid .parking-slot').forEach(el => {
                    if (el.classList.contains('selected')) {
                        el.classList.remove('selected');
                        const targetSlotId = el.querySelector('.slot-id').innerText;
                        const originalSlot = db.slots.find(s => s.id === targetSlotId);
                        const originalStatus = getSlotActiveStatus(originalSlot);
                        el.querySelector('.slot-indicator-dot').className = `slot-indicator-dot ${originalStatus}`;
                        el.querySelector('.slot-status-label').innerText = "Available";
                    }
                });
                
                if (activeSelectedSlot === slot.id) {
                    activeSelectedSlot = null;
                    document.getElementById('display-selected-slot').innerText = "None";
                    document.getElementById('btn-submit-booking').disabled = true;
                } else {
                    activeSelectedSlot = slot.id;
                    slotEl.classList.add('selected');
                    slotEl.querySelector('.slot-indicator-dot').className = `slot-indicator-dot selected`;
                    slotEl.querySelector('.slot-status-label').innerText = "Selected";
                    document.getElementById('display-selected-slot').innerText = slot.id;
                    document.getElementById('btn-submit-booking').disabled = false;
                }
            });
        }
        
        gridContainer.appendChild(slotEl);
    });
    lucide.createIcons();
}

let pendingBooking = null;
let activePaymentMethod = 'card';

function closePaymentModal() {
    document.getElementById('payment-modal').classList.add('hide');
    pendingBooking = null;
}

function selectPaymentMethod(method) {
    activePaymentMethod = method;
    
    // Update button states
    document.querySelectorAll('.pay-method-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    document.getElementById(`pay-method-${method}`).classList.add('active');
    
    // Update content states
    document.querySelectorAll('.pay-method-content').forEach(content => {
        content.classList.remove('active');
    });
    document.getElementById(`pay-content-${method}`).classList.add('active');
}

function submitBooking() {
    const vehicleNoInput = document.getElementById('vehicle-no');
    const vehicleNo = vehicleNoInput.value.trim().toUpperCase();
    const duration = parseInt(document.getElementById('booking-duration').value);
    const checkinInput = document.getElementById('booking-checkin');
    
    // Validate inputs
    if (!vehicleNo) {
        document.getElementById('vehicle-no-error').classList.remove('hide');
        vehicleNoInput.focus();
        return;
    } else {
        document.getElementById('vehicle-no-error').classList.add('hide');
    }
    
    if (!activeSelectedSlot) {
        showToast('Please select a parking spot first', 'warning');
        return;
    }
    
    // Math & Pricing
    const rate = db.rates[currentSelectedVehicleType];
    const cost = rate * duration;
    
    const checkinTime = new Date(checkinInput.value);
    const checkoutTime = new Date(checkinTime.getTime() + duration * 60 * 60 * 1000);
    
    // Store in global pending booking details (ISO dates)
    pendingBooking = {
        vehicleNo: vehicleNo,
        duration: duration,
        cost: cost,
        vehicleType: currentSelectedVehicleType,
        slotId: activeSelectedSlot,
        checkInTime: checkinTime.toISOString(),
        checkOutTime: checkoutTime.toISOString()
    };
    
    // Populate payment modal UI
    document.getElementById('pay-detail-slot').innerText = `Slot: ${activeSelectedSlot}`;
    document.getElementById('pay-detail-vehicle').innerText = `Plate: ${vehicleNo}`;
    document.getElementById('pay-detail-amount').innerText = `₹${cost.toFixed(2)}`;
    document.getElementById('btn-pay-amount').innerText = `₹${cost.toFixed(2)}`;
    
    // Show payment modal
    selectPaymentMethod('card');
    document.getElementById('payment-modal').classList.remove('hide');
}

function processPayment() {
    if (!pendingBooking) return;
    
    const cost = pendingBooking.cost;
    
    // Validation based on payment method
    if (activePaymentMethod === 'card') {
        const cardNo = document.getElementById('pay-card-number').value.trim();
        const cardExpiry = document.getElementById('pay-card-expiry').value.trim();
        const cardCvv = document.getElementById('pay-card-cvv').value.trim();
        
        if (!cardNo || !cardExpiry || !cardCvv) {
            showToast('Please fill out your card details to pay.', 'warning');
            return;
        }
    } else if (activePaymentMethod === 'upi') {
        const upiId = document.getElementById('pay-upi-id').value.trim();
        if (!upiId) {
            showToast('Please enter your UPI ID or scan the QR Code.', 'warning');
            return;
        }
    }
    
    // 1. Hide Payment Modal
    document.getElementById('payment-modal').classList.add('hide');
    
    // 2. Open Processing Modal
    const procModal = document.getElementById('processing-modal');
    const spinner = document.getElementById('processing-spinner');
    const success = document.getElementById('processing-success');
    
    procModal.classList.remove('hide');
    spinner.classList.remove('hide');
    success.classList.add('hide');
    
    // 3. Simulate secure server verification (2.2 seconds)
    setTimeout(() => {
        // Change to success state
        spinner.classList.add('hide');
        success.classList.remove('hide');
        
        // Generate booking registration details
        const slotIdx = db.slots.findIndex(s => s.id === pendingBooking.slotId);
        const bookingId = 'BK-' + Math.floor(100000 + Math.random() * 900000);
        
        db.slots[slotIdx].status = 'booked';
        db.slots[slotIdx].bookingId = bookingId;
        
        const newBooking = {
            id: bookingId,
            userId: session.user,
            vehicleNo: pendingBooking.vehicleNo,
            vehicleType: pendingBooking.vehicleType,
            slotId: pendingBooking.slotId,
            duration: pendingBooking.duration,
            cost: cost,
            startTime: pendingBooking.checkInTime,
            checkInTime: pendingBooking.checkInTime,
            checkOutTime: pendingBooking.checkOutTime,
            status: 'active'
        };
        db.bookings.push(newBooking);
        
        // Sync database
        syncDb();
        
        // Clean fields in form
        document.getElementById('vehicle-no').value = '';
        
        // Clear card fields
        document.getElementById('pay-card-number').value = '';
        document.getElementById('pay-card-expiry').value = '';
        document.getElementById('pay-card-cvv').value = '';
        document.getElementById('pay-upi-id').value = '';
        
        // Clear selected slots variables
        activeSelectedSlot = null;
        
        // 4. Close processing modal and show the beautiful Success Confirmation Modal
        setTimeout(() => {
            procModal.classList.add('hide');
            
            const checkinTime = new Date(pendingBooking.checkInTime);
            const checkoutTime = new Date(pendingBooking.checkOutTime);
            
            // Populate Success Confirmation Card
            document.getElementById('confirm-ticket-id').innerText = bookingId;
            document.getElementById('confirm-vehicle-type').innerText = pendingBooking.vehicleType.toUpperCase();
            document.getElementById('confirm-vehicle-no').innerText = pendingBooking.vehicleNo;
            document.getElementById('confirm-slot-id').innerText = pendingBooking.slotId;
            document.getElementById('confirm-checkin-date').innerText = formatDateBeautiful(checkinTime);
            document.getElementById('confirm-checkin-time').innerText = formatTimeBeautiful(checkinTime);
            document.getElementById('confirm-checkout-date').innerText = formatDateBeautiful(checkoutTime);
            document.getElementById('confirm-checkout-time').innerText = formatTimeBeautiful(checkoutTime);
            
            // Format pay method
            const methodLabel = activePaymentMethod === 'card' ? 'Debit/Credit Card' : 'UPI / QR Code';
            document.getElementById('confirm-pay-method').innerText = methodLabel;
            document.getElementById('confirm-total-paid').innerText = `₹${cost.toFixed(2)}`;
            
            // Set QR code payload
            const qrPayload = JSON.stringify({
                ticketId: bookingId,
                slotId: pendingBooking.slotId,
                plate: pendingBooking.vehicleNo,
                checkIn: pendingBooking.checkInTime,
                checkOut: pendingBooking.checkOutTime
            });
            document.getElementById('confirm-qr-image').src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrPayload)}`;
            
            // Show success confirmation modal
            document.getElementById('booking-success-modal').classList.remove('hide');
            
            // Refresh User grid
            renderUserSlotsGrid();
            
            showToast('Payment Authorized & Booking Confirmed!', 'success');
        }, 1500);
        
    }, 2200);
}

/* ==========================================================================
   USER PASSES VIEW LOGIC
   ========================================================================== */
function renderUserPassesList() {
    const container = document.getElementById('passes-container');
    container.innerHTML = '';
    
    // Filter bookings belonging to current user
    const userBookings = db.bookings.filter(b => b.userId === session.user).reverse();
    
    if (userBookings.length === 0) {
        container.innerHTML = `<div class="empty-state">
            <i data-lucide="info"></i>
            <p>No active or past bookings found.</p>
        </div>`;
        document.getElementById('pass-detail-placeholder').classList.remove('hide');
        document.getElementById('pass-detail-active').classList.add('hide');
        lucide.createIcons();
        return;
    }
    
    userBookings.forEach(booking => {
        const item = document.createElement('div');
        item.className = 'pass-list-item';
        item.setAttribute('id', `pass-item-${booking.id}`);
        item.onclick = () => viewPassDetails(booking.id);
        
        const isCurrentActive = booking.status === 'active';
        const pillClass = isCurrentActive ? 'active' : 'completed';
        const pillText = isCurrentActive ? 'Active' : 'Expired';
        
        item.innerHTML = `
            <div class="pass-item-details">
                <span class="pass-item-slot">Spot ${booking.slotId}</span>
                <span class="pass-item-sub">${booking.vehicleNo} • ${booking.startTime.split(',')[0]}</span>
            </div>
            <span class="pass-status-pill ${pillClass}">${pillText}</span>
        `;
        
        container.appendChild(item);
    });
}

function viewPassDetails(bookingId) {
    // Highlight list item
    document.querySelectorAll('.pass-list-item').forEach(el => el.classList.remove('active'));
    const targetItem = document.getElementById(`pass-item-${bookingId}`);
    if (targetItem) targetItem.classList.add('active');
    
    const booking = db.bookings.find(b => b.id === bookingId);
    if (!booking) return;
    
    // Display Ticket container
    document.getElementById('pass-detail-placeholder').classList.add('hide');
    const ticketPanel = document.getElementById('pass-detail-active');
    ticketPanel.classList.remove('hide');
    
    // Setup ticket elements
    document.getElementById('ticket-val-vehicle').innerText = booking.vehicleNo;
    document.getElementById('ticket-val-slot').innerText = booking.slotId;
    
    const checkinDate = new Date(booking.checkInTime || booking.startTime);
    const checkoutDate = booking.checkOutTime ? new Date(booking.checkOutTime) : null;
    
    document.getElementById('ticket-val-checkin-date').innerText = formatDateBeautiful(checkinDate);
    document.getElementById('ticket-val-checkin-time').innerText = formatTimeBeautiful(checkinDate);
    document.getElementById('ticket-val-checkout-date').innerText = checkoutDate ? formatDateBeautiful(checkoutDate) : 'N/A';
    document.getElementById('ticket-val-checkout-time').innerText = checkoutDate ? formatTimeBeautiful(checkoutDate) : '';
    document.getElementById('ticket-val-type').innerText = booking.vehicleType.toUpperCase();
    document.getElementById('ticket-val-cost').innerText = `₹${booking.cost.toFixed(2)}`;
    
    const statusBadge = document.getElementById('ticket-badge');
    if (booking.status === 'active') {
        statusBadge.className = "ticket-status active-badge";
        statusBadge.innerText = "ACTIVE";
    } else {
        statusBadge.className = "ticket-status completed-badge";
        statusBadge.innerText = "EXPIRED / COMPLETED";
    }
    
    // Generate QR Code using a stable, free URL QR Code generator API
    const qrData = JSON.stringify({
        bookingId: booking.id,
        vehicle: booking.vehicleNo,
        spot: booking.slotId,
        expires: booking.startTime
    });
    
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrData)}`;
    document.getElementById('ticket-qr-image').src = qrUrl;
    
    lucide.createIcons();
}

function printTicket() {
    const printContent = document.getElementById('parking-ticket-content').outerHTML;
    const styleLink = '<link rel="stylesheet" href="style.css">';
    const fontLink = '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;700&family=JetBrains+Mono&display=swap" rel="stylesheet">';
    
    const printWindow = window.open('', '_blank', 'width=450,height=650');
    printWindow.document.write(`
        <html>
        <head>
            <title>Print SmartPark Pass</title>
            ${fontLink}
            ${styleLink}
            <style>
                body {
                    background: white !important;
                    color: black !important;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    padding: 20px;
                }
                .parking-ticket {
                    border: 1px solid #ddd;
                    box-shadow: none !important;
                    background: white !important;
                    color: #111 !important;
                }
                .ticket-header {
                    background: #f3f4f6 !important;
                    color: #111 !important;
                    border-bottom: 2px dashed #ccc !important;
                }
                .ticket-logo i { color: #3b82f6 !important; }
                .ticket-status { background: #d1fae5 !important; color: #065f46 !important; }
                .ticket-body { background: white !important; }
                .ticket-qr-container { border: 1px solid #eee; }
                .detail-col .val { color: #111 !important; }
                .detail-col .val.accent { color: #3b82f6 !important; }
                .ticket-footer { background: #f9fafb !important; border-top: 2px dashed #ccc !important; }
                .btn { display: none !important; }
            </style>
        </head>
        <body>
            ${printContent}
            <script>
                // Wait for image loading
                window.onload = function() {
                    window.print();
                    setTimeout(function() { window.close(); }, 500);
                }
            </script>
        </body>
        </html>
    `);
    printWindow.document.close();
}

function closeConfirmModalAndGoToPasses() {
    document.getElementById('booking-success-modal').classList.add('hide');
    switchUserTab('passes');
    const ticketId = document.getElementById('confirm-ticket-id').innerText;
    if (ticketId) {
        viewPassDetails(ticketId);
    }
}

function printConfirmationTicket() {
    const ticketId = document.getElementById('confirm-ticket-id').innerText;
    if (ticketId) {
        viewPassDetails(ticketId);
        printTicket();
    }
}

/* ==========================================================================
   USER CUSTOMER SUPPORT FLOW
   ========================================================================== */
function renderUserTicketsList() {
    const container = document.getElementById('user-tickets-container');
    container.innerHTML = '';
    
    const userTickets = db.tickets.filter(t => t.userId === session.user).reverse();
    
    if (userTickets.length === 0) {
        container.innerHTML = `<div class="empty-state">
            <i data-lucide="info"></i>
            <p>You have not submitted any support requests.</p>
        </div>`;
        lucide.createIcons();
        return;
    }
    
    userTickets.forEach(ticket => {
        const item = document.createElement('div');
        const isActive = activeTicketId === ticket.id;
        item.className = `ticket-list-item ${isActive ? 'active' : ''}`;
        
        let statusClass = 'open';
        if (ticket.status === 'replied') statusClass = 'replied';
        if (ticket.status === 'resolved') statusClass = 'resolved';
        
        item.innerHTML = `
            <div class="ticket-item-header">
                <span class="ticket-item-title">${ticket.title}</span>
                <span class="ticket-status-pill ${statusClass}">${ticket.status}</span>
            </div>
            <p class="ticket-item-desc">${ticket.description}</p>
            <div class="ticket-item-footer">
                <span>ID: ${ticket.id}</span>
                <span>Category: ${ticket.category}</span>
            </div>
        `;
        
        item.onclick = () => loadUserSupportChat(ticket.id);
        container.appendChild(item);
    });
}

function loadUserSupportChat(ticketId) {
    activeTicketId = ticketId;
    renderUserTicketsList(); // Refresh highlighting
    
    const ticket = db.tickets.find(t => t.id === ticketId);
    if (!ticket) return;
    
    // Since users view their tickets, they see the chat inside a modal/expanded section. 
    // In our prototype, let's build the interactive chat inside the Support tab layout.
    // Let's dynamically replace the Create Form area with the Chat panel, 
    // adding a "Back to Form" button for maximum UI friendliness!
    
    const formCard = document.querySelector('.support-form-card');
    formCard.innerHTML = `
        <div class="chat-header">
            <div>
                <h4>Ticket: ${ticket.title}</h4>
                <span class="chat-meta">Status: <strong style="text-transform:uppercase;">${ticket.status}</strong></span>
            </div>
            <button class="btn btn-secondary btn-sm" onclick="restoreSupportForm()">
                <i data-lucide="plus-circle"></i> New Ticket
            </button>
        </div>
        
        <div class="chat-messages" id="user-chat-messages-container">
            <!-- Filled dynamically -->
        </div>
        
        <div class="chat-input-bar">
            <input type="text" id="user-chat-input" placeholder="Type message to support team..." onkeypress="handleUserChatKeypress(event)">
            <button class="btn btn-primary" onclick="sendUserChatReply()">
                <i data-lucide="send"></i>
            </button>
        </div>
    `;
    
    renderChatMessages(ticket, 'user-chat-messages-container');
    lucide.createIcons();
}

function renderChatMessages(ticket, containerId) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '';
    
    ticket.messages.forEach(msg => {
        const bubble = document.createElement('div');
        bubble.className = `chat-bubble ${msg.sender}`;
        
        bubble.innerHTML = `
            <div>${msg.text}</div>
            <span class="chat-bubble-time">${msg.time}</span>
        `;
        container.appendChild(bubble);
    });
    
    // Auto Scroll to bottom
    container.scrollTop = container.scrollHeight;
}

function restoreSupportForm() {
    activeTicketId = null;
    renderUserTicketsList();
    
    const formCard = document.querySelector('.support-form-card');
    formCard.innerHTML = `
        <h3>File a Support Request</h3>
        <div class="form-group">
            <label for="ticket-category">Category</label>
            <select id="ticket-category" class="form-control">
                <option value="Billing & Charges">Billing & Payments</option>
                <option value="Access Gate / QR Code">Access Gate / QR Code</option>
                <option value="Slot Occupied/Blocked">Blocked / Occupied Spot</option>
                <option value="Other App Issues">Other App Issues</option>
            </select>
        </div>
        <div class="form-group">
            <label for="ticket-title">Issue Summary</label>
            <input type="text" id="ticket-title" placeholder="Briefly describe the problem" class="form-control">
        </div>
        <div class="form-group">
            <label for="ticket-description">Detailed Description</label>
            <textarea id="ticket-description" placeholder="Include any vehicle details or slot numbers..." rows="5" class="form-control"></textarea>
        </div>
        <button class="btn btn-primary btn-block" onclick="submitSupportTicket()">
            <i data-lucide="send"></i> Submit Ticket
        </button>
    `;
    lucide.createIcons();
}

function submitSupportTicket() {
    const titleInput = document.getElementById('ticket-title');
    const descInput = document.getElementById('ticket-description');
    const category = document.getElementById('ticket-category').value;
    
    const title = titleInput.value.trim();
    const desc = descInput.value.trim();
    
    if (!title || !desc) {
        showToast('Please fill out all support request fields', 'warning');
        return;
    }
    
    const ticketId = 'T-' + Math.floor(100 + Math.random() * 900);
    const newTicket = {
        id: ticketId,
        userId: session.user,
        category: category,
        title: title,
        description: desc,
        status: 'open',
        date: new Date().toLocaleString(),
        messages: [
            { sender: 'user', text: desc, time: 'Just now' }
        ]
    };
    
    db.tickets.push(newTicket);
    syncDb();
    
    showToast('Support ticket logged successfully!', 'success');
    
    titleInput.value = '';
    descInput.value = '';
    
    renderUserTicketsList();
}

function handleUserChatKeypress(e) {
    if (e.key === 'Enter') {
        sendUserChatReply();
    }
}

function sendUserChatReply() {
    const input = document.getElementById('user-chat-input');
    const msgText = input.value.trim();
    if (!msgText) return;
    
    const ticket = db.tickets.find(t => t.id === activeTicketId);
    if (!ticket) return;
    
    ticket.messages.push({
        sender: 'user',
        text: msgText,
        time: 'Just now'
    });
    ticket.status = 'open'; // Re-open or alert admin
    
    syncDb();
    input.value = '';
    renderChatMessages(ticket, 'user-chat-messages-container');
    
    // Simulate auto AI/Agent reply after 2 seconds for incredible UI interactive response!
    setTimeout(() => {
        if (activeTicketId === ticket.id) {
            ticket.messages.push({
                sender: 'admin',
                text: '[Auto-Reply] Thank you for updating your ticket. A support technician has been assigned and will review your message shortly.',
                time: '1 min ago'
            });
            syncDb();
            renderChatMessages(ticket, 'user-chat-messages-container');
        }
    }, 2000);
}

/* ==========================================================================
   ADMIN PORTAL OPERATIONS
   ========================================================================== */
function showAdminDashboard() {
    switchAdminTab('overview');
}

function renderAdminDashboard() {
    showAdminDashboard();
}

function switchAdminTab(tabName) {
    // Hide all tabs
    document.querySelectorAll('#view-admin .dashboard-tab').forEach((tab) => {
        tab.classList.remove('active');
    });
    
    // Deactivate all nav links
    document.querySelectorAll('#view-admin .sidebar-nav .nav-item').forEach((link) => {
        link.classList.remove('active');
    });

    const tabMap = {
        'overview': 0,
        'bookings': 1,
        'counter': 2,
        'scanner': 3,
        'support': 4,
        'settings': 5
    };
    
    document.querySelectorAll('#view-admin .nav-item')[tabMap[tabName]].classList.add('active');
    
    const activeTab = document.getElementById(`admin-tab-${tabName}`);
    activeTab.classList.add('active');

    // Header Title
    const headerTitle = document.getElementById('admin-header-title');
    const headerSub = document.getElementById('admin-header-subtitle');
    
    if (tabName === 'overview') {
        headerTitle.innerText = "Operations Console";
        headerSub.innerText = "Real-time status monitoring, revenue reporting, and spot diagnostics";
        activeSelectedSlot = null;
        renderAdminOverviewTab();
    } else if (tabName === 'bookings') {
        headerTitle.innerText = "System Bookings Register";
        headerSub.innerText = "Comprehensive log audit of active and completed parking reserves";
        renderBookingLogsTable();
    } else if (tabName === 'counter') {
        headerTitle.innerText = "On-Spot Ticket Counter";
        headerSub.innerText = "Direct counter booking terminal for printed drive-in passes";
        activeAdminSelectedSlot = null;
        
        // Initialize default datetime
        const checkinInput = document.getElementById('admin-book-checkin');
        if (checkinInput) {
            const now = new Date();
            const localDatetime = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
            checkinInput.value = localDatetime;
        }
        
        calculateAdminBookingCost();
        renderAdminBookingSlotsGrid();
    } else if (tabName === 'scanner') {
        headerTitle.innerText = "Access Control QR Scanner";
        headerSub.innerText = "Verify customer QR entry passes and trigger gate barriers";
        
        document.getElementById('scanner-ticket-id').value = '';
        document.getElementById('gate-verification-result').innerHTML = `
            <div class="empty-state" style="padding: 1rem 0; text-align: center;">
                <i data-lucide="shield-alert" style="color: var(--color-warning); margin: 0 auto 0.5rem; display: block;"></i>
                <p style="font-size: 0.8rem; color: var(--color-text-muted);">Waiting for ticket pass scan...</p>
            </div>
        `;
        document.getElementById('gate-action-container').classList.add('hide');
        document.getElementById('gate-barrier-animation').classList.add('hide');
        document.getElementById('gate-barrier-animation').classList.remove('gate-open');
        
        populateScannerDemoDropdown();
    } else if (tabName === 'support') {
        headerTitle.innerText = "Help Desk Tickets Inbox";
        headerSub.innerText = "Resolve user complaints, update ticket statuses, and respond in chat";
        activeTicketId = null;
        renderAdminTicketsInbox();
    } else if (tabName === 'settings') {
        headerTitle.innerText = "Parking Tariffs & Testing";
        headerSub.innerText = "Edit hourly prices and trigger diagnostic scripts";
        loadAdminRatesSettings();
    }
    
    // Render support ticket badge in navigation
    const openCount = db.tickets.filter(t => t.status === 'open').length;
    const badge = document.getElementById('admin-badge-tickets');
    if (openCount > 0) {
        badge.innerText = openCount;
        badge.classList.remove('hide');
    } else {
        badge.classList.add('hide');
    }

    lucide.createIcons();
}

function renderAdminOverviewTab() {
    // 1. Calculate KPI Metrics
    const totalRevenue = db.bookings.reduce((sum, b) => sum + b.cost, 0);
    const activeCount = db.slots.filter(s => s.status === 'occupied').length;
    const occupancyRate = (activeCount / db.slots.length) * 100;
    const openTicketsCount = db.tickets.filter(t => t.status === 'open').length;
    
    document.getElementById('kpi-revenue').innerText = `₹${totalRevenue.toFixed(2)}`;
    document.getElementById('kpi-occupancy').innerText = `${occupancyRate.toFixed(1)}%`;
    document.getElementById('kpi-occupancy-progress').style.width = `${occupancyRate}%`;
    document.getElementById('kpi-active-bookings').innerText = activeCount;
    document.getElementById('kpi-total-spots').innerText = `Out of ${db.slots.length} spots`;
    document.getElementById('kpi-open-tickets').innerText = openTicketsCount;
    
    // 2. Render Slots Grid
    renderAdminSlotsGrid();
    
    // 3. Reset diagnostic panel
    resetAdminDiagnosticPanel();
}

function changeAdminFloor(floor) {
    currentAdminFloor = floor;
    document.querySelectorAll('#admin-tab-overview .floor-selector .floor-btn').forEach((btn) => {
        btn.classList.remove('active');
    });
    document.getElementById(`admin-floor-btn-${floor}`).classList.add('active');
    
    renderAdminSlotsGrid();
    resetAdminDiagnosticPanel();
}

function renderAdminSlotsGrid() {
    const gridContainer = document.getElementById('admin-slots-grid');
    gridContainer.innerHTML = '';
    
    const activeSlots = db.slots.filter(s => s.floor === currentAdminFloor);
    
    activeSlots.forEach(slot => {
        const activeStatus = getSlotActiveStatus(slot);
        const slotEl = document.createElement('div');
        slotEl.className = `parking-slot ${activeStatus} ${slot.type}`;
        if (activeSelectedSlot === slot.id) slotEl.classList.add('selected');
        
        let labelText = "Available";
        if (activeStatus === 'occupied') labelText = "Occupied";
        if (activeStatus === 'reserved') labelText = "Booked";
        if (activeStatus === 'maintenance') labelText = "Blocked";
        
        const iconMap = {
            car: 'car',
            bike: 'bike',
            auto: 'car-front',
            heavy: 'truck'
        };
        const iconName = iconMap[slot.type] || 'car';
        
        slotEl.innerHTML = `
            <div class="slot-indicator-dot ${activeSelectedSlot === slot.id ? 'selected' : activeStatus}"></div>
            <i data-lucide="${iconName}" class="slot-vehicle-icon"></i>
            <span class="slot-id">${slot.id}</span>
            <span class="slot-status-label">${labelText}</span>
        `;
        
        slotEl.onclick = () => inspectSlotAdmin(slot.id);
        gridContainer.appendChild(slotEl);
    });
    lucide.createIcons();
}

function resetAdminDiagnosticPanel() {
    const panel = document.getElementById('admin-diagnostic-panel');
    panel.innerHTML = `
        <div class="empty-state">
            <i data-lucide="info"></i>
            <h4>Spot Details</h4>
            <p>Click any slot in the grid to inspect details, view active occupier info, or toggle maintenance block.</p>
        </div>
    `;
    lucide.createIcons();
}

function inspectSlotAdmin(slotId) {
    activeSelectedSlot = slotId;
    
    // Refresh grid to reflect selected highlighting
    renderAdminSlotsGrid();
    
    const slot = db.slots.find(s => s.id === slotId);
    if (!slot) return;
    
    const activeStatus = getSlotActiveStatus(slot);
    const panel = document.getElementById('admin-diagnostic-panel');
    
    let statusClass = 'open'; // CSS pill classes mapping
    if (activeStatus === 'occupied') statusClass = 'replied';
    if (activeStatus === 'reserved') statusClass = 'open';
    if (activeStatus === 'maintenance') statusClass = 'open';
    if (activeStatus === 'available') statusClass = 'resolved';
    
    let detailsHtml = '';
    if (slot.status === 'occupied' && slot.bookingId) {
        const booking = db.bookings.find(b => b.id === slot.bookingId);
        if (booking) {
            detailsHtml = `
                <div class="diagnostic-item">
                    <span>Active Booking ID</span>
                    <span>${booking.id}</span>
                </div>
                <div class="diagnostic-item">
                    <span>Occupier Account</span>
                    <span>${booking.userId}</span>
                </div>
                <div class="diagnostic-item">
                    <span>Vehicle Details</span>
                    <span>${booking.vehicleType.toUpperCase()} - ${booking.vehicleNo}</span>
                </div>
                <div class="diagnostic-item">
                    <span>Check-In Time</span>
                    <span>${formatDateBeautiful(booking.checkInTime || booking.startTime)} ${formatTimeBeautiful(booking.checkInTime || booking.startTime)}</span>
                </div>
                <div class="diagnostic-item">
                    <span>Check-Out Time</span>
                    <span>${booking.checkOutTime ? (formatDateBeautiful(booking.checkOutTime) + ' ' + formatTimeBeautiful(booking.checkOutTime)) : 'N/A'}</span>
                </div>
                <div class="diagnostic-item">
                    <span>Duration & Cost</span>
                    <span>${booking.duration} hr(s) / ₹${booking.cost.toFixed(2)}</span>
                </div>
            `;
        }
    } else {
        detailsHtml = `
            <div class="empty-state" style="padding: 1.5rem 0;">
                <i data-lucide="sparkles" style="color:var(--color-success);"></i>
                <p>Spot is currently free of active reservations.</p>
            </div>
        `;
    }
    
    panel.innerHTML = `
        <div class="diagnostic-header">
            <h4>Spot ${slot.id}</h4>
            <span class="ticket-status-pill ${statusClass}">${activeStatus}</span>
        </div>
        
        <div class="diagnostic-body">
            <div class="diagnostic-item">
                <span>Dedicated Floor/Zone</span>
                <span>Floor ${slot.floor} (${slot.type.toUpperCase()}s)</span>
            </div>
            ${detailsHtml}
        </div>
        
        <div class="diagnostic-actions" style="margin-top: 1.5rem; display: flex; flex-direction: column; gap: 0.75rem;">
            ${slot.status === 'occupied' ? `
                <button class="btn btn-secondary btn-block" onclick="releaseSlotAdmin('${slot.id}')">
                    <i data-lucide="log-out"></i> Release Spot (End Reserve)
                </button>
            ` : ''}
            
            ${slot.status === 'available' ? `
                <button class="btn btn-accent btn-block" onclick="setSlotMaintenance('${slot.id}', true)">
                    <i data-lucide="wrench"></i> Block (Maintenance)
                </button>
            ` : ''}
            
            ${slot.status === 'maintenance' ? `
                <button class="btn btn-primary btn-block" onclick="setSlotMaintenance('${slot.id}', false)">
                    <i data-lucide="check"></i> Unblock Spot
                </button>
            ` : ''}
        </div>
    `;
    lucide.createIcons();
}

function releaseSlotAdmin(slotId) {
    const slot = db.slots.find(s => s.id === slotId);
    if (!slot || !slot.bookingId) return;
    
    // Complete booking record
    const bookingIdx = db.bookings.findIndex(b => b.id === slot.bookingId);
    if (bookingIdx !== -1) {
        db.bookings[bookingIdx].status = 'completed';
    }
    
    // Free slot
    slot.status = 'available';
    slot.bookingId = null;
    
    syncDb();
    showToast(`Slot ${slotId} released and set available`, 'success');
    renderAdminOverviewTab();
}

function setSlotMaintenance(slotId, block) {
    const slot = db.slots.find(s => s.id === slotId);
    if (!slot) return;
    
    slot.status = block ? 'maintenance' : 'available';
    syncDb();
    
    showToast(`Slot ${slotId} is now ${block ? 'Blocked' : 'Available'}`, 'info');
    renderAdminOverviewTab();
}

/* ==========================================================================
   ADMIN BOOKING LOGS REGISTER
   ========================================================================== */
function renderBookingLogsTable() {
    const tableBody = document.getElementById('admin-bookings-table-body');
    tableBody.innerHTML = '';
    
    const query = document.getElementById('admin-booking-search').value.toLowerCase();
    const typeFilter = document.getElementById('admin-booking-filter-type').value;
    const statusFilter = document.getElementById('admin-booking-filter-status').value;
    
    // Sort bookings to display newest first
    let filteredBookings = [...db.bookings].reverse();
    
    // Apply filters
    filteredBookings = filteredBookings.filter(b => {
        const matchesQuery = 
            b.id.toLowerCase().includes(query) ||
            b.userId.toLowerCase().includes(query) ||
            b.slotId.toLowerCase().includes(query) ||
            b.vehicleNo.toLowerCase().includes(query);
            
        const matchesType = typeFilter === 'all' || b.vehicleType === typeFilter;
        const matchesStatus = statusFilter === 'all' || b.status === statusFilter;
        
        return matchesQuery && matchesType && matchesStatus;
    });
    
    if (filteredBookings.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="10" style="text-align:center; padding: 2rem; color:var(--color-text-muted);">No records found matching current criteria.</td></tr>`;
        return;
    }
    
    filteredBookings.forEach(b => {
        const row = document.createElement('tr');
        
        const isCurrentActive = b.status === 'active';
        const pillClass = isCurrentActive ? 'active' : 'completed';
        
        row.innerHTML = `
            <td style="font-family:'JetBrains Mono'; font-weight:700;">${b.id}</td>
            <td>${b.userId}</td>
            <td style="font-family:'JetBrains Mono'; font-weight:700; color:var(--primary-hover);">${b.slotId}</td>
            <td><span style="text-transform:uppercase; font-size:0.75rem; font-weight:700;">${b.vehicleType}</span></td>
            <td style="font-family:'JetBrains Mono';">${b.vehicleNo}</td>
            <td style="font-size:0.78rem;">${b.startTime}</td>
            <td>${b.duration} hr(s)</td>
            <td style="font-weight:700; color:var(--color-success);">₹${b.cost.toFixed(2)}</td>
            <td><span class="status-pill ${pillClass}">${b.status.toUpperCase()}</span></td>
            <td>
                ${isCurrentActive ? `
                    <button class="btn btn-secondary btn-sm" onclick="releaseSlotFromLogsTable('${b.id}', '${b.slotId}')">
                        End Reserve
                    </button>
                ` : `<span style="color:var(--color-text-muted);">Checked Out</span>`}
            </td>
        `;
        tableBody.appendChild(row);
    });
}

function releaseSlotFromLogsTable(bookingId, slotId) {
    // Release booking & slot
    const slot = db.slots.find(s => s.id === slotId);
    if (slot) {
        slot.status = 'available';
        slot.bookingId = null;
    }
    
    const bookingIdx = db.bookings.findIndex(b => b.id === bookingId);
    if (bookingIdx !== -1) {
        db.bookings[bookingIdx].status = 'completed';
    }
    
    syncDb();
    showToast(`Booking ${bookingId} closed. Slot ${slotId} freed.`, 'success');
    renderBookingLogsTable();
}

/* ==========================================================================
   ADMIN HELP DESK TICKETS
   ========================================================================== */
function renderAdminTicketsInbox() {
    const listContainer = document.getElementById('admin-tickets-list');
    listContainer.innerHTML = '';
    
    // Sort tickets: Open tickets first, then newest
    const sortedTickets = [...db.tickets].sort((a,b) => {
        if (a.status === 'open' && b.status !== 'open') return -1;
        if (a.status !== 'open' && b.status === 'open') return 1;
        return new Date(b.date) - new Date(a.date);
    });
    
    if (sortedTickets.length === 0) {
        listContainer.innerHTML = `<div class="empty-state">
            <i data-lucide="info"></i>
            <p>Inbox is empty.</p>
        </div>`;
        lucide.createIcons();
        return;
    }
    
    sortedTickets.forEach(ticket => {
        const item = document.createElement('div');
        const isActive = activeTicketId === ticket.id;
        item.className = `ticket-list-item ${isActive ? 'active' : ''}`;
        
        let statusClass = 'open';
        if (ticket.status === 'replied') statusClass = 'replied';
        if (ticket.status === 'resolved') statusClass = 'resolved';
        
        item.innerHTML = `
            <div class="ticket-item-header">
                <span class="ticket-item-title">${ticket.title}</span>
                <span class="ticket-status-pill ${statusClass}">${ticket.status}</span>
            </div>
            <p class="ticket-item-desc">${ticket.description}</p>
            <div class="ticket-item-footer">
                <span>Account: ${ticket.userId}</span>
                <span>ID: ${ticket.id}</span>
            </div>
        `;
        
        item.onclick = () => loadAdminTicketChat(ticket.id);
        listContainer.appendChild(item);
    });
}

function loadAdminTicketChat(ticketId) {
    activeTicketId = ticketId;
    renderAdminTicketsInbox(); // Refresh highlights
    
    const ticket = db.tickets.find(t => t.id === ticketId);
    if (!ticket) return;
    
    document.getElementById('admin-ticket-chat-placeholder').classList.add('hide');
    const chatContainer = document.getElementById('admin-ticket-chat-active');
    chatContainer.classList.remove('hide');
    
    document.getElementById('admin-chat-title').innerText = ticket.title;
    document.getElementById('admin-chat-subtitle').innerText = `Customer Account: ${ticket.userId} | Category: ${ticket.category}`;
    
    renderChatMessages(ticket, 'admin-chat-messages-container');
    lucide.createIcons();
}

function handleAdminChatKeypress(e) {
    if (e.key === 'Enter') {
        sendAdminChatReply();
    }
}

function sendAdminChatReply() {
    const input = document.getElementById('admin-chat-input');
    const msgText = input.value.trim();
    if (!msgText) return;
    
    const ticket = db.tickets.find(t => t.id === activeTicketId);
    if (!ticket) return;
    
    ticket.messages.push({
        sender: 'admin',
        text: msgText,
        time: 'Just now'
    });
    
    ticket.status = 'replied';
    syncDb();
    
    input.value = '';
    renderChatMessages(ticket, 'admin-chat-messages-container');
    renderAdminTicketsInbox();
}

function resolveTicketAdmin() {
    const ticket = db.tickets.find(t => t.id === activeTicketId);
    if (!ticket) return;
    
    ticket.status = 'resolved';
    ticket.messages.push({
        sender: 'admin',
        text: '[Notification] This support request has been marked as RESOLVED by the administrator.',
        time: 'Just now'
    });
    
    syncDb();
    renderChatMessages(ticket, 'admin-chat-messages-container');
    renderAdminTicketsInbox();
    showToast(`Ticket ${ticket.id} Resolved`, 'success');
}

/* ==========================================================================
   ADMIN SETTINGS & PRICE CONTROLS
   ========================================================================== */
function loadAdminRatesSettings() {
    document.getElementById('rate-car').value = db.rates.car;
    document.getElementById('rate-bike').value = db.rates.bike;
    document.getElementById('rate-auto').value = db.rates.auto;
    document.getElementById('rate-heavy').value = db.rates.heavy;
}

function updateHourlyRates() {
    const carRate = parseFloat(document.getElementById('rate-car').value);
    const bikeRate = parseFloat(document.getElementById('rate-bike').value);
    const autoRate = parseFloat(document.getElementById('rate-auto').value);
    const heavyRate = parseFloat(document.getElementById('rate-heavy').value);
    
    if (isNaN(carRate) || isNaN(bikeRate) || isNaN(autoRate) || isNaN(heavyRate)) {
        showToast('Rates must be valid numeric values', 'warning');
        return;
    }
    
    db.rates.car = carRate;
    db.rates.bike = bikeRate;
    db.rates.auto = autoRate;
    db.rates.heavy = heavyRate;
    
    syncDb();
    showToast('Pricing rates updated successfully', 'success');
}

// Diagnostics Simulator Triggers
function triggerRandomSimulatedOccupancy() {
    // Pick 12 random slots and occupy them
    const shuffledSlots = [...db.slots].sort(() => 0.5 - Math.random());
    const countToOccupy = Math.floor(6 + Math.random() * 8); // occupy 6 to 14 spots
    
    let occupiedCounter = 0;
    
    for (let i = 0; i < shuffledSlots.length; i++) {
        if (occupiedCounter >= countToOccupy) break;
        
        const slot = db.slots.find(s => s.id === shuffledSlots[i].id);
        if (slot && slot.status === 'available') {
            const plateLetters = "MH12AB,DL3C,KA51P,MH14CT,HR26C".split(',');
            const randPlate = plateLetters[Math.floor(Math.random() * plateLetters.length)] + Math.floor(1000 + Math.random()*9000);
            
            const bookingId = 'BK-' + Math.floor(100000 + Math.random()*900000);
            slot.status = 'occupied';
            slot.bookingId = bookingId;
            
            // Log a simulation booking
            const simBooking = {
                id: bookingId,
                userId: 'customer_' + Math.floor(100 + Math.random()*899) + '@gmail.com',
                vehicleNo: randPlate,
                vehicleType: slot.type,
                slotId: slot.id,
                duration: Math.floor(2 + Math.random()*6),
                cost: db.rates[slot.type] * Math.floor(2 + Math.random()*6),
                startTime: new Date(Date.now() - Math.random() * 7200000).toLocaleString(), // 0-2 hrs ago
                status: 'active'
            };
            db.bookings.push(simBooking);
            occupiedCounter++;
        }
    }
    
    syncDb();
    showToast(`Simulation traffic populated! Occupied ${occupiedCounter} spots.`, 'success');
    
    // Refresh Active Tab
    const activeTab = document.querySelector('#view-admin .nav-item.active').innerText.toLowerCase();
    if (activeTab.includes('overview')) renderAdminOverviewTab();
    if (activeTab.includes('bookings')) renderBookingLogsTable();
}

function clearAllBookingsAndReset() {
    if (confirm("Are you sure you want to restore the system to factory defaults? All user bookings and support files will be wiped!")) {
        localStorage.removeItem(STORAGE_PREFIX + 'slots');
        localStorage.removeItem(STORAGE_PREFIX + 'rates');
        localStorage.removeItem(STORAGE_PREFIX + 'bookings');
        localStorage.removeItem(STORAGE_PREFIX + 'tickets');
        
        db.slots = defaultSlots;
        db.rates = defaultRates;
        db.bookings = [];
        db.tickets = defaultTickets;
        
        syncDb();
        showToast('Database wiped and reset successfully', 'success');
        
        // Refresh routing
        initAppRouting();
    }
}

/* ==========================================================================
   TOAST SYSTEM
   ========================================================================== */
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    toast.innerText = message;
    
    // Reset classes
    toast.className = 'toast-message';
    
    // Add styling colors
    if (type === 'success') {
        toast.style.borderColor = 'var(--color-success)';
        toast.style.boxShadow = '0 0 20px rgba(16, 185, 129, 0.2)';
    } else if (type === 'danger') {
        toast.style.borderColor = 'var(--color-danger)';
        toast.style.boxShadow = '0 0 20px rgba(244, 63, 94, 0.2)';
    } else if (type === 'warning') {
        toast.style.borderColor = 'var(--color-warning)';
        toast.style.boxShadow = '0 0 20px rgba(245, 158, 11, 0.2)';
    } else {
        toast.style.borderColor = 'var(--border-glass-glow)';
        toast.style.boxShadow = 'var(--shadow-glow)';
    }
    
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3500);
}

// Expose functions globally to window for HTML event handlers
window.switchAuthTab = switchAuthTab;
window.switchUserLoginType = switchUserLoginType;
window.handlePhoneAuth = handlePhoneAuth;
window.resendOtp = resendOtp;
window.handleEmailUserAuth = handleEmailUserAuth;
window.handleAdminAuth = handleAdminAuth;
window.switchUserTab = switchUserTab;
window.logout = logout;
window.selectVehicleType = selectVehicleType;
window.changeBookingFloor = changeBookingFloor;
window.calculateBookingCost = calculateBookingCost;
window.submitBooking = submitBooking;
window.viewPassDetails = viewPassDetails;
window.printTicket = printTicket;
window.submitSupportTicket = submitSupportTicket;
window.restoreSupportForm = restoreSupportForm;
window.sendUserChatReply = sendUserChatReply;
window.handleUserChatKeypress = handleUserChatKeypress;
window.switchAdminTab = switchAdminTab;
window.changeAdminFloor = changeAdminFloor;
window.releaseSlotAdmin = releaseSlotAdmin;
window.setSlotMaintenance = setSlotMaintenance;
window.renderBookingLogsTable = renderBookingLogsTable;
window.releaseSlotFromLogsTable = releaseSlotFromLogsTable;
window.loadAdminTicketChat = loadAdminTicketChat;
window.sendAdminChatReply = sendAdminChatReply;
window.handleAdminChatKeypress = handleAdminChatKeypress;
window.resolveTicketAdmin = resolveTicketAdmin;
window.updateHourlyRates = updateHourlyRates;
window.triggerRandomSimulatedOccupancy = triggerRandomSimulatedOccupancy;
window.clearAllBookingsAndReset = clearAllBookingsAndReset;
window.closePaymentModal = closePaymentModal;
window.selectPaymentMethod = selectPaymentMethod;
window.processPayment = processPayment;
window.closeConfirmModalAndGoToPasses = closeConfirmModalAndGoToPasses;
window.printConfirmationTicket = printConfirmationTicket;

/* ==========================================================================
   ADMIN COUNTER TICKET BOOKING FLOW
   ========================================================================== */
let activeAdminSelectedSlot = null;
let currentAdminBookingFloor = 'A';

function changeAdminBookingFloor(floor) {
    currentAdminBookingFloor = floor;
    
    // Update active button state
    document.querySelectorAll('#admin-tab-counter .floor-selector .floor-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    const btns = document.querySelectorAll('#admin-tab-counter .floor-selector .floor-btn');
    if (floor === 'A') btns[0].classList.add('active');
    if (floor === 'B') btns[1].classList.add('active');
    if (floor === 'C') btns[2].classList.add('active');
    if (floor === 'D') btns[3].classList.add('active');
    
    renderAdminBookingSlotsGrid();
}

function calculateAdminBookingCost() {
    const vehicleType = document.getElementById('admin-book-vehicle-type').value;
    const duration = parseInt(document.getElementById('admin-book-duration').value);
    const checkinInput = document.getElementById('admin-book-checkin');
    
    const rate = db.rates[vehicleType];
    const total = rate * duration;
    
    let checkinDateStr = 'N/A';
    let checkinTimeStr = 'N/A';
    let checkoutDateStr = 'N/A';
    let checkoutTimeStr = 'N/A';
    
    if (checkinInput && checkinInput.value) {
        const checkinTime = new Date(checkinInput.value);
        const checkoutTime = new Date(checkinTime.getTime() + duration * 60 * 60 * 1000);
        
        checkinDateStr = formatDateBeautiful(checkinTime);
        checkinTimeStr = formatTimeBeautiful(checkinTime);
        checkoutDateStr = formatDateBeautiful(checkoutTime);
        checkoutTimeStr = formatTimeBeautiful(checkoutTime);
    }
    
    document.getElementById('admin-summary-rate').innerText = `₹${rate.toFixed(2)}`;
    document.getElementById('admin-summary-checkin').innerHTML = `
        <span style="display:block;">${checkinDateStr}</span>
        <span style="display:block; font-size:0.7rem; color:var(--color-text-muted);">${checkinTimeStr}</span>
    `;
    document.getElementById('admin-summary-checkout').innerHTML = `
        <span style="display:block;">${checkoutDateStr}</span>
        <span style="display:block; font-size:0.7rem; color:var(--color-text-muted);">${checkoutTimeStr}</span>
    `;
    document.getElementById('admin-summary-total').innerText = `₹${total.toFixed(2)}`;
}

function renderAdminBookingSlotsGrid() {
    const gridContainer = document.getElementById('admin-booking-slots-grid');
    if (!gridContainer) return;
    gridContainer.innerHTML = '';
    
    const activeSlots = db.slots.filter(s => s.floor === currentAdminBookingFloor);
    
    activeSlots.forEach(slot => {
        const activeStatus = getSlotActiveStatus(slot);
        const slotEl = document.createElement('div');
        slotEl.className = `parking-slot ${activeStatus} ${slot.type}`;
        
        if (activeAdminSelectedSlot === slot.id) {
            slotEl.classList.add('selected');
        }
        
        let labelText = "Available";
        if (activeStatus === 'occupied') labelText = "Occupied";
        if (activeStatus === 'reserved') labelText = "Booked";
        if (activeStatus === 'maintenance') labelText = "Blocked";
        
        const iconMap = {
            car: 'car',
            bike: 'bike',
            auto: 'car-front',
            heavy: 'truck'
        };
        const iconName = iconMap[slot.type] || 'car';
        
        slotEl.innerHTML = `
            <div class="slot-indicator-dot ${activeAdminSelectedSlot === slot.id ? 'selected' : activeStatus}"></div>
            <i data-lucide="${iconName}" class="slot-vehicle-icon"></i>
            <span class="slot-id">${slot.id}</span>
            <span class="slot-status-label">${labelText}</span>
        `;
        
        if (activeStatus === 'available') {
            slotEl.addEventListener('click', () => {
                document.querySelectorAll('#admin-booking-slots-grid .parking-slot').forEach(el => {
                    if (el.classList.contains('selected')) {
                        el.classList.remove('selected');
                        const targetSlotId = el.querySelector('.slot-id').innerText;
                        const originalSlot = db.slots.find(s => s.id === targetSlotId);
                        const originalStatus = getSlotActiveStatus(originalSlot);
                        el.querySelector('.slot-indicator-dot').className = `slot-indicator-dot ${originalStatus}`;
                        el.querySelector('.slot-status-label').innerText = "Available";
                    }
                });
                
                if (activeAdminSelectedSlot === slot.id) {
                    activeAdminSelectedSlot = null;
                    document.getElementById('admin-display-selected-slot').innerText = "None";
                    document.getElementById('btn-admin-submit-booking').disabled = true;
                } else {
                    activeAdminSelectedSlot = slot.id;
                    slotEl.classList.add('selected');
                    slotEl.querySelector('.slot-indicator-dot').className = `slot-indicator-dot selected`;
                    slotEl.querySelector('.slot-status-label').innerText = "Selected";
                    document.getElementById('admin-display-selected-slot').innerText = slot.id;
                    document.getElementById('btn-admin-submit-booking').disabled = false;
                }
            });
        }
        
        gridContainer.appendChild(slotEl);
    });
    lucide.createIcons();
}

function submitAdminBooking() {
    const vehicleNoInput = document.getElementById('admin-book-vehicle-no');
    const vehicleNo = vehicleNoInput.value.trim().toUpperCase();
    const vehicleType = document.getElementById('admin-book-vehicle-type').value;
    const duration = parseInt(document.getElementById('admin-book-duration').value);
    const checkinInput = document.getElementById('admin-book-checkin');
    
    if (!checkinInput || !checkinInput.value) {
        showToast('Please select a check-in date and time', 'warning');
        return;
    }
    
    if (!vehicleNo) {
        document.getElementById('admin-book-vehicle-no-error').classList.remove('hide');
        vehicleNoInput.focus();
        return;
    } else {
        document.getElementById('admin-book-vehicle-no-error').classList.add('hide');
    }
    
    if (!activeAdminSelectedSlot) {
        showToast('Please select a parking spot first', 'warning');
        return;
    }
    
    const checkinTime = new Date(checkinInput.value);
    const checkoutTime = new Date(checkinTime.getTime() + duration * 60 * 60 * 1000);
    const rate = db.rates[vehicleType];
    const cost = rate * duration;
    
    const slotIdx = db.slots.findIndex(s => s.id === activeAdminSelectedSlot);
    const bookingId = 'BK-' + Math.floor(100000 + Math.random() * 900000);
    
    db.slots[slotIdx].status = 'occupied';
    db.slots[slotIdx].bookingId = bookingId;
    
    const newBooking = {
        id: bookingId,
        userId: 'Counter Operator',
        vehicleNo: vehicleNo,
        vehicleType: vehicleType,
        slotId: activeAdminSelectedSlot,
        duration: duration,
        cost: cost,
        startTime: checkinTime.toISOString(),
        checkInTime: checkinTime.toISOString(),
        checkOutTime: checkoutTime.toISOString(),
        status: 'active'
    };
    db.bookings.push(newBooking);
    
    syncDb();
    
    document.getElementById('admin-book-vehicle-no').value = '';
    activeAdminSelectedSlot = null;
    document.getElementById('admin-display-selected-slot').innerText = "None";
    document.getElementById('btn-admin-submit-booking').disabled = true;
    
    showToast(`On-Spot Pass ${bookingId} Issued Successfully!`, 'success');
    
    setTimeout(() => {
        const printWindow = window.open('', '_blank', 'width=800,height=600');
        const qrPayload = JSON.stringify({
            ticketId: bookingId,
            slotId: newBooking.slotId,
            plate: newBooking.vehicleNo,
            checkIn: newBooking.checkInTime,
            checkOut: newBooking.checkOutTime
        });
        
        printWindow.document.write(`
            <html>
            <head>
                <title>Parking Ticket ${bookingId}</title>
                <style>
                    body { font-family: 'Courier New', monospace; padding: 20px; text-align: center; color: #333; }
                    .ticket { border: 2px dashed #000; padding: 20px; display: inline-block; max-width: 350px; }
                    h2 { margin: 0 0 10px 0; }
                    hr { border: 1px dashed #000; }
                    .details { text-align: left; margin: 15px 0; font-size: 14px; }
                    .details-row { display: flex; justify-content: space-between; margin-bottom: 5px; }
                    .qr { margin-top: 15px; }
                </style>
            </head>
            <body>
                <div class="ticket">
                    <h2>SMARTPARK ON-SPOT</h2>
                    <p>Drive-in Reservation Ticket</p>
                    <hr>
                    <div class="details">
                        <div class="details-row"><span>Ticket ID:</span><strong>${bookingId}</strong></div>
                        <div class="details-row"><span>Vehicle No:</span><strong>${vehicleNo}</strong></div>
                        <div class="details-row"><span>Vehicle Type:</span><strong>${vehicleType.toUpperCase()}</strong></div>
                        <div class="details-row"><span>Parking Spot:</span><strong>${newBooking.slotId}</strong></div>
                        <div class="details-row"><span>Check-In:</span><strong>${formatDateBeautiful(checkinTime)} ${formatTimeBeautiful(checkinTime)}</strong></div>
                        <div class="details-row"><span>Check-Out:</span><strong>${formatDateBeautiful(checkoutTime)} ${formatTimeBeautiful(checkoutTime)}</strong></div>
                        <div class="details-row"><span>Total Charges:</span><strong>₹${cost.toFixed(2)}</strong></div>
                    </div>
                    <hr>
                    <div class="qr">
                        <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(qrPayload)}" />
                    </div>
                    <p style="font-size: 10px; margin-top: 15px;">Thank you for parking with us!</p>
                </div>
                <script>
                    window.onload = function() {
                        window.print();
                        setTimeout(function() { window.close(); }, 500);
                    }
                </script>
            </body>
            </html>
        `);
        printWindow.document.close();
    }, 500);
    
    renderAdminBookingSlotsGrid();
}

window.changeAdminBookingFloor = changeAdminBookingFloor;
window.calculateAdminBookingCost = calculateAdminBookingCost;
window.renderAdminBookingSlotsGrid = renderAdminBookingSlotsGrid;
window.submitAdminBooking = submitAdminBooking;

/* ==========================================================================
   ADMIN ACCESS CONTROL GATE QR SCANNER
   ========================================================================== */
let verifiedBookingId = null;

function onAdminVehicleTypeChange() {
    const vehicleType = document.getElementById('admin-book-vehicle-type').value;
    const floorMap = { car: 'A', bike: 'B', auto: 'C', heavy: 'D' };
    changeAdminBookingFloor(floorMap[vehicleType]);
    calculateAdminBookingCost();
}

function populateScannerDemoDropdown() {
    const dropdown = document.getElementById('demo-active-reservations');
    if (!dropdown) return;
    dropdown.innerHTML = '<option value="">-- Select booking to simulate scan --</option>';
    
    // Find active bookings where the slot status is 'booked'
    const pendingBookings = db.bookings.filter(b => b.status === 'active' && db.slots.find(s => s.id === b.slotId && s.status === 'booked'));
    
    pendingBookings.forEach(b => {
        const opt = document.createElement('option');
        opt.value = b.id;
        opt.innerText = `${b.id} - ${b.vehicleNo} [Slot ${b.slotId}]`;
        dropdown.appendChild(opt);
    });
}

function verifyScannedTicketId() {
    const ticketIdInput = document.getElementById('scanner-ticket-id');
    const ticketId = ticketIdInput.value.trim().toUpperCase();
    const resultBox = document.getElementById('gate-verification-result');
    const actionContainer = document.getElementById('gate-action-container');
    const gateAnim = document.getElementById('gate-barrier-animation');
    
    actionContainer.classList.add('hide');
    gateAnim.classList.add('hide');
    
    if (!ticketId) {
        showToast('Please enter a ticket ID to verify', 'warning');
        return;
    }
    
    const booking = db.bookings.find(b => b.id === ticketId);
    if (!booking) {
        resultBox.innerHTML = `
            <div style="text-align: center; color: var(--color-danger); padding: 0.5rem 0;">
                <i data-lucide="x-circle" style="width: 32px; height: 32px; margin: 0 auto 0.5rem; display: block;"></i>
                <strong>ACCESS DENIED</strong>
                <p style="font-size: 0.78rem; color: var(--color-text-muted); margin-top: 0.25rem;">Ticket ID "${ticketId}" was not found in database.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }
    
    const slot = db.slots.find(s => s.id === booking.slotId);
    if (slot && slot.status === 'occupied') {
        resultBox.innerHTML = `
            <div style="text-align: center; color: var(--color-warning); padding: 0.5rem 0;">
                <i data-lucide="alert-triangle" style="width: 32px; height: 32px; margin: 0 auto 0.5rem; display: block;"></i>
                <strong>ALREADY CHECKED IN</strong>
                <p style="font-size: 0.78rem; color: var(--color-text-muted); margin-top: 0.25rem;">Ticket ${booking.id} is already checked-in inside Slot ${booking.slotId}.</p>
            </div>
        `;
        lucide.createIcons();
        return;
    }
    
    verifiedBookingId = booking.id;
    
    const checkinTime = new Date(booking.checkInTime || booking.startTime);
    const checkoutTime = new Date(booking.checkOutTime);
    
    resultBox.innerHTML = `
        <div style="display: flex; flex-direction: column; gap: 0.5rem;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid rgba(255,255,255,0.05); padding-bottom: 0.5rem;">
                <span style="color:var(--color-success); font-weight:700; font-size:0.8rem;"><i data-lucide="check-circle" style="width:14px; height:14px; vertical-align:middle; margin-right:0.25rem;"></i> TICKET VERIFIED</span>
                <span style="font-family:'JetBrains Mono', monospace; font-size:0.8rem; font-weight:700; color:white;">${booking.id}</span>
            </div>
            <div style="font-size: 0.8rem; display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; padding-top: 0.25rem;">
                <div><span style="color:var(--color-text-muted); font-size:0.7rem; display:block;">PLATE NO</span><strong>${booking.vehicleNo}</strong></div>
                <div><span style="color:var(--color-text-muted); font-size:0.7rem; display:block;">PARKING SLOT</span><strong style="color:var(--primary-hover);">${booking.slotId}</strong></div>
                <div style="grid-column: span 2;"><span style="color:var(--color-text-muted); font-size:0.7rem; display:block;">CHECK-IN TIME</span><strong>${formatDateBeautiful(checkinTime)} ${formatTimeBeautiful(checkinTime)}</strong></div>
                <div style="grid-column: span 2;"><span style="color:var(--color-text-muted); font-size:0.7rem; display:block;">CHECK-OUT TIME</span><strong>${formatDateBeautiful(checkoutTime)} ${formatTimeBeautiful(checkoutTime)}</strong></div>
            </div>
        </div>
    `;
    lucide.createIcons();
    actionContainer.classList.remove('hide');
}

function simulateQrCodeScan(ticketId) {
    if (!ticketId) return;
    document.getElementById('scanner-ticket-id').value = ticketId;
    verifyScannedTicketId();
}

function approveGateEntry() {
    if (!verifiedBookingId) return;
    
    const booking = db.bookings.find(b => b.id === verifiedBookingId);
    if (!booking) return;
    
    const slotIdx = db.slots.findIndex(s => s.id === booking.slotId);
    if (slotIdx === -1) return;
    
    // Update slot status to occupied
    db.slots[slotIdx].status = 'occupied';
    
    syncDb();
    
    // Hide actions & trigger gate animations
    document.getElementById('gate-action-container').classList.add('hide');
    const gateAnim = document.getElementById('gate-barrier-animation');
    gateAnim.classList.remove('hide');
    gateAnim.classList.add('gate-open');
    
    showToast(`Access Granted! Welcome Plate ${booking.vehicleNo}`, 'success');
    
    setTimeout(() => {
        // Reset console state after 4 seconds
        gateAnim.classList.remove('gate-open');
        gateAnim.classList.add('hide');
        document.getElementById('scanner-ticket-id').value = '';
        document.getElementById('gate-verification-result').innerHTML = `
            <div class="empty-state" style="padding: 1rem 0; text-align: center;">
                <i data-lucide="shield-alert" style="color: var(--color-warning); margin: 0 auto 0.5rem; display: block;"></i>
                <p style="font-size: 0.8rem; color: var(--color-text-muted);">Waiting for ticket pass scan...</p>
            </div>
        `;
        lucide.createIcons();
        verifiedBookingId = null;
        
        // Refresh dropdown
        populateScannerDemoDropdown();
    }, 4000);
}

window.onAdminVehicleTypeChange = onAdminVehicleTypeChange;
window.verifyScannedTicketId = verifyScannedTicketId;
window.simulateQrCodeScan = simulateQrCodeScan;
window.approveGateEntry = approveGateEntry;
window.changeAdminBookingFloor = changeAdminBookingFloor;
window.calculateAdminBookingCost = calculateAdminBookingCost;
window.renderAdminBookingSlotsGrid = renderAdminBookingSlotsGrid;
window.submitAdminBooking = submitAdminBooking;

/* ==========================================================================
   THEME SWITCHER CONTROL (LIGHT / DARK)
   ========================================================================== */
function initTheme() {
    const savedTheme = localStorage.getItem(STORAGE_PREFIX + 'theme') || 'dark';
    applyTheme(savedTheme);
}

function applyTheme(theme) {
    if (theme === 'light') {
        document.body.classList.add('light-mode');
        document.body.classList.remove('dark-mode');
    } else {
        document.body.classList.remove('light-mode');
        document.body.classList.add('dark-mode');
    }
    localStorage.setItem(STORAGE_PREFIX + 'theme', theme);
    // Refresh icons inside buttons/badges
    setTimeout(() => {
        lucide.createIcons();
    }, 50);
}

function toggleTheme() {
    const currentTheme = localStorage.getItem(STORAGE_PREFIX + 'theme') || 'dark';
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
    applyTheme(nextTheme);
}

window.toggleTheme = toggleTheme;

