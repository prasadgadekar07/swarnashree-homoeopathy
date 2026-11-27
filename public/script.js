let currentLang = "en";
let clinicWhatsApp = "919309576244";

const navbar = document.getElementById("navbar");
const heroSection = document.getElementById("hero");
const topProgress = document.getElementById("topProgress");
const heroParallax = document.getElementById("heroParallax");
const botanicalCard = document.getElementById("botanicalCard");
const langToggleBtn = document.getElementById("langToggle");
const menuToggleBtn = document.getElementById("menuToggle");
const navLinks = document.getElementById("navLinks");
const bookingForm = document.getElementById("bookingForm");
const bookingSuccess = document.getElementById("bookingSuccess");
const submitBtn = document.getElementById("submitBtn");
const formMessage = document.getElementById("formMessage");

// Load public backend config
fetch("/api/config")
  .then((res) => (res.ok ? res.json() : null))
  .then((cfg) => {
    if (cfg && cfg.whatsappNumber) {
      clinicWhatsApp = cfg.whatsappNumber;
    }
  })
  .catch(() => {});

// Transparent-to-solid navbar + scroll progress + subtle parallax
function handleScrollEffects() {
  const scrollY = window.scrollY;
  const docHeight = document.documentElement.scrollHeight - window.innerHeight;
  const pct = docHeight > 0 ? Math.min(100, (scrollY / docHeight) * 100) : 0;

  if (topProgress) {
    topProgress.style.width = `${pct}%`;
  }

  const heroHeight = heroSection ? heroSection.offsetHeight - 90 : 320;
  const pastHero = scrollY > Math.max(120, heroHeight);

  if (navbar) {
    navbar.classList.toggle("is-solid", pastHero);
    navbar.classList.toggle("is-hero", !pastHero);
  }

  if (heroParallax && scrollY < window.innerHeight * 1.4) {
    heroParallax.style.transform = `translate3d(0, ${Math.round(scrollY * 0.14)}px, 0)`;
  }
}

window.addEventListener("scroll", handleScrollEffects, { passive: true });
handleScrollEffects();

// Mobile menu toggle
if (menuToggleBtn && navLinks) {
  menuToggleBtn.addEventListener("click", () => {
    const isOpen = navLinks.classList.toggle("open");
    menuToggleBtn.setAttribute("aria-expanded", String(isOpen));
  });

  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => {
      navLinks.classList.remove("open");
      menuToggleBtn.setAttribute("aria-expanded", "false");
    });
  });
}

// Bilingual switcher (English <-> Marathi)
if (langToggleBtn) {
  langToggleBtn.addEventListener("click", () => {
    currentLang = currentLang === "en" ? "mr" : "en";
    document.documentElement.lang = currentLang;
    langToggleBtn.textContent = currentLang === "en" ? "मराठी" : "English";

    document.querySelectorAll("[data-en]").forEach((el) => {
      const val = el.getAttribute(`data-${currentLang}`);
      if (val !== null) {
        el.innerHTML = val;
      }
    });
  });
}

// Subtle 3D tilt on Hero Botanical Card
if (botanicalCard) {
  botanicalCard.addEventListener("mousemove", (e) => {
    const rect = botanicalCard.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    botanicalCard.style.transform = `rotateY(${x * 9}deg) rotateX(${-y * 9}deg)`;
  });

  botanicalCard.addEventListener("mouseleave", () => {
    botanicalCard.style.transform = "rotateY(0deg) rotateX(0deg)";
  });
}

// Subtle 3D tilt on Service Cards
document.querySelectorAll(".tilt-card").forEach((card) => {
  card.addEventListener("mousemove", (e) => {
    const rect = card.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    card.style.transform = `translateY(-4px) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`;
  });

  card.addEventListener("mouseleave", () => {
    card.style.transform = "";
  });
});

// Subtle magnetic pull on CTA buttons
document.querySelectorAll(".magnetic-btn").forEach((btn) => {
  btn.addEventListener("mousemove", (e) => {
    const rect = btn.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * 0.14;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * 0.14;
    btn.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
  });

  btn.addEventListener("mouseleave", () => {
    btn.style.transform = "";
  });
});

// FAQ Accordion
document.querySelectorAll(".faq-trigger").forEach((trigger) => {
  trigger.addEventListener("click", () => {
    const item = trigger.closest(".faq-item");
    if (!item) return;
    const expanded = item.classList.toggle("open");
    trigger.setAttribute("aria-expanded", String(expanded));
  });
});

// Appointment Booking Form -> Backend API + WhatsApp Confirmation
if (bookingForm) {
  bookingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    formMessage.classList.add("hidden");
    formMessage.textContent = "";

    const payload = {
      patientName: document.getElementById("patientName").value.trim(),
      age: document.getElementById("patientAge").value.trim(),
      gender: document.getElementById("patientGender").value,
      city: document.getElementById("patientCity").value.trim(),
      phone: document.getElementById("patientPhone").value.trim(),
      consultMode: document.getElementById("consultType").value,
      preferredDate: document.getElementById("preferredDate").value,
      concern: document.getElementById("healthConcern").value.trim(),
      language: currentLang,
    };

    if (!payload.patientName || !payload.age || !payload.phone || !payload.city || !payload.concern) {
      formMessage.textContent =
        currentLang === "mr"
          ? "कृपया सर्व आवश्यक माहिती भरा."
          : "Please fill in all required fields.";
      formMessage.classList.remove("hidden");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = currentLang === "mr" ? "नोंदणी सुरू आहे..." : "Saving Appointment...";

    try {
      const response = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Could not save appointment.");
      }

      document.getElementById("displayRef").textContent = result.bookingRef;

      const waText =
        currentLang === "mr"
          ? `नमस्कार डॉ. पूजा गाडेकर (स्वर्णश्री होमीओपॅथी),\nमी अपॉइंटमेंटसाठी नोंदणी केली आहे.\n*Booking ID:* ${result.bookingRef}\n*नाव:* ${payload.patientName} (${payload.age} वर्षे)\n*शहर:* ${payload.city}\n*प्रकार:* ${payload.consultMode}\n*तक्रार:* ${payload.concern}`
          : `Hello Dr. Pooja Gadekar (Swarnashree Homoeopathy),\nI have submitted an appointment request.\n*Booking ID:* ${result.bookingRef}\n*Patient:* ${payload.patientName} (${payload.age} yrs)\n*City:* ${payload.city}\n*Mode:* ${payload.consultMode}\n*Concern:* ${payload.concern}`;

      document.getElementById("whatsappConfirmBtn").href =
        `https://wa.me/${clinicWhatsApp}?text=${encodeURIComponent(waText)}`;

      bookingForm.classList.add("hidden");
      bookingSuccess.classList.remove("hidden");
      bookingForm.reset();
    } catch (err) {
      formMessage.textContent = err.message;
      formMessage.classList.remove("hidden");
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent =
        currentLang === "mr" ? "अपॉइंटमेंट बुक करा" : "Book Appointment Now";
    }
  });
}

const bookAnotherBtn = document.getElementById("bookAnotherBtn");
if (bookAnotherBtn) {
  bookAnotherBtn.addEventListener("click", () => {
    bookingSuccess.classList.add("hidden");
    bookingForm.classList.remove("hidden");
  });
}



// Medical Disclaimer & Privacy Policy Modals
document.querySelectorAll(".legal-trigger").forEach((btn) => {
  btn.addEventListener("click", () => {
    const modal = document.getElementById(btn.getAttribute("data-modal"));
    if (modal) modal.classList.remove("hidden");
  });
});

document.querySelectorAll(".legal-modal").forEach((modal) => {
  modal.addEventListener("click", (e) => {
    if (e.target === modal || e.target.classList.contains("modal-close")) {
      modal.classList.add("hidden");
    }
  });
});