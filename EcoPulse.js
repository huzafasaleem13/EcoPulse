const appState = {
  activeView: "home",

  appliances: {
    ac: { name: "Air Conditioner", draw: 1.5, active: true },
    ev: { name: "EV Charger", draw: 3.2, active: false },
    lights: { name: "Smart Lights", draw: 0.15, active: true },
    washer: { name: "Washing Machine", draw: 0.75, active: true },
  },

  solarPeak: 4.5,
  batterySoc: 78,

  plannerSelected: [],
  plannerData: [
    { name: "Install Premium Solar Panels", money: 1450, co2: 3800 },
    { name: "Upgrade to Energy Star Heat Pump", money: 380, co2: 1200 },
    { name: "Switch Household Lighting to LED", money: 120, co2: 240 },
    { name: "Adopt Smart Draft Seal Window Glaze", money: 160, co2: 450 },
    { name: "Cut Meat Portion Days (2 days/week)", money: 220, co2: 320 },
    { name: "Use Cold Water Laundry Wash", money: 60, co2: 110 },
  ],
};

let balanceChartInstance = null;

document.addEventListener("DOMContentLoaded", () => {
  const toastEl = document.getElementById("ecoToast");
  appState.toast = new bootstrap.Toast(toastEl, { delay: 4000 });

  setupCommunityStatCounters();

  initSmartMeterChart();

  updateDashboardMetrics();

  const hash = window.location.hash.replace("#", "");
  if (
    hash &&
    ["home", "dashboard", "calculator", "planner", "contact"].includes(hash)
  ) {
    switchView(hash);
  }

  window.addEventListener("scroll", () => {
    const nav = document.getElementById("mainNavbar");
    if (window.scrollY > 50) {
      nav.classList.add("scrolled");
    } else {
      nav.classList.remove("scrolled");
    }
  });
});

function switchView(viewId) {
  document.querySelectorAll(".app-view").forEach((view) => {
    view.classList.remove("active");
  });

  const targetView = document.getElementById(`view-${viewId}`);
  if (targetView) {
    targetView.classList.add("active");
  }

  document.querySelectorAll(".navbar-nav .nav-link").forEach((link) => {
    link.classList.remove("active");
  });

  const navLink = document.getElementById(`nav-${viewId}`);
  if (navLink) {
    navLink.classList.add("active");
  }

  const navbarCollapse = document.getElementById("navbarContent");
  if (navbarCollapse.classList.contains("show")) {
    const bsCollapse = bootstrap.Collapse.getInstance(navbarCollapse);
    if (bsCollapse) bsCollapse.hide();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });

  appState.activeView = viewId;
  window.location.hash = viewId;

  if (viewId === "dashboard" && balanceChartInstance) {
    setTimeout(() => {
      balanceChartInstance.resize();
      balanceChartInstance.update();
    }, 300);
  }
}

function triggerToast(message, isSuccess = true) {
  const toastMsg = document.getElementById("toastMessage");
  const toastIcon = document.querySelector("#ecoToast i");

  toastMsg.innerText = message;
  if (isSuccess) {
    toastIcon.className = "fa-solid fa-circle-check text-success fs-5";
  } else {
    toastIcon.className = "fa-solid fa-circle-exclamation text-warning fs-5";
  }

  appState.toast.show();
}

function updateDashboardMetrics() {
  let totalUsage = 0;
  Object.keys(appState.appliances).forEach((key) => {
    if (appState.appliances[key].active) {
      totalUsage += appState.appliances[key].draw;
    }
  });

  const solarGen = appState.solarPeak;
  const netFlow = totalUsage - solarGen;

  document.getElementById("dash-usage").innerText =
    `${totalUsage.toFixed(2)} kW`;
  document.getElementById("dash-solar").innerText = `${solarGen.toFixed(2)} kW`;

  const netEl = document.getElementById("dash-net");
  const netStatusEl = document.getElementById("dash-net-status");

  if (netFlow < 0) {
    netEl.innerText = `${netFlow.toFixed(2)} kW`;
    netEl.className = "stat-value text-success";
    netStatusEl.innerHTML = `<i class="fa-solid fa-circle-arrow-up me-1"></i> Exporting Surplus`;

    document.getElementById("dashboard-notice").innerHTML = `
            <div class="d-flex gap-2">
              <i class="fa-solid fa-circle-info text-success mt-1"></i>
              <p class="mb-0 small text-secondary">
                Your household is currently generating a solar surplus of <strong>${Math.abs(netFlow).toFixed(2)} kW</strong>! This surplus is exported to the regional grid at $0.12/kWh.
              </p>
            </div>`;
  } else if (netFlow > 0) {
    netEl.innerText = `+${netFlow.toFixed(2)} kW`;
    netEl.className = "stat-value text-primary";
    netStatusEl.innerHTML = `<i class="fa-solid fa-circle-arrow-down me-1"></i> Drawing from Grid`;

    document.getElementById("dashboard-notice").innerHTML = `
            <div class="d-flex gap-2">
              <i class="fa-solid fa-triangle-exclamation text-warning mt-1"></i>
              <p class="mb-0 small text-secondary">
                Home consumption exceeds solar generation. Drawing <strong>${netFlow.toFixed(2)} kW</strong> from the grid. Turn off appliance toggles to offset grid draw.
              </p>
            </div>`;
  } else {
    netEl.innerText = `0.00 kW`;
    netEl.className = "stat-value text-dark";
    netStatusEl.innerHTML = `<i class="fa-solid fa-equals me-1"></i> Net Zero Balance`;

    document.getElementById("dashboard-notice").innerHTML = `
            <div class="d-flex gap-2">
              <i class="fa-solid fa-circle-check text-success mt-1"></i>
              <p class="mb-0 small text-secondary">
                Perfect Energy Balance achieved! You are drawing zero energy from the public grid.
              </p>
            </div>`;
  }

  if (netFlow < 0) {
    appState.batterySoc = Math.min(100, appState.batterySoc + 1);
    document.getElementById("dash-battery").innerText =
      `${appState.batterySoc}%`;
  } else if (netFlow > 0) {
    appState.batterySoc = Math.max(10, appState.batterySoc - 1);
    document.getElementById("dash-battery").innerText =
      `${appState.batterySoc}%`;
  }

  if (balanceChartInstance && balanceChartInstance.config.data.datasets) {
    const activeScale = document.querySelector(
      ".btn-group button.active",
    ).innerText;
    if (activeScale === "Live") {
      const usageDataset = balanceChartInstance.config.data.datasets[0].data;
      const solarDataset = balanceChartInstance.config.data.datasets[1].data;

      usageDataset.push(totalUsage);
      usageDataset.shift();

      solarDataset.push(solarGen);
      solarDataset.shift();

      balanceChartInstance.update("none");
    }
  }
}

function toggleAppliance(key) {
  const checkbox = document.getElementById(`switch-${key}`);
  const card = document.getElementById(`switch-${key}-card`);

  if (checkbox) {
    const isActive = checkbox.checked;
    appState.appliances[key].active = isActive;

    if (isActive) {
      card.classList.add("active");
      triggerToast(
        `${appState.appliances[key].name} online, drawing ${appState.appliances[key].draw} kW.`,
      );
    } else {
      card.classList.remove("active");
      triggerToast(
        `${appState.appliances[key].name} offline, power load minimized.`,
      );
    }

    updateDashboardMetrics();
  }
}

function initSmartMeterChart() {
  const ctx = document.getElementById("energyBalanceChart").getContext("2d");

  const dayLabels = [
    "06:00 AM",
    "09:00 AM",
    "12:00 PM",
    "03:00 PM",
    "06:00 PM",
    "09:00 PM",
    "12:00 AM",
    "03:00 AM",
  ];
  const mockUsage = [1.2, 1.8, 2.4, 2.8, 3.5, 4.1, 2.2, 1.1];
  const mockSolar = [0.5, 3.2, 4.8, 4.2, 1.5, 0.0, 0.0, 0.0];

  balanceChartInstance = new Chart(ctx, {
    type: "line",
    data: {
      labels: dayLabels,
      datasets: [
        {
          label: "Home Power Consumption (kW)",
          data: mockUsage,
          borderColor: "#1e293b",
          backgroundColor: "rgba(30, 41, 59, 0.04)",
          borderWidth: 3,
          tension: 0.35,
          fill: true,
        },
        {
          label: "Solar Panel Generation (kW)",
          data: mockSolar,
          borderColor: "#f59e0b",
          backgroundColor: "rgba(245, 158, 11, 0.04)",
          borderWidth: 3,
          tension: 0.35,
          fill: true,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: "bottom",
          labels: {
            font: { family: "Inter", size: 12 },
            usePointStyle: true,
          },
        },
      },
      scales: {
        y: {
          beginAtZero: true,
          title: {
            display: true,
            text: "Kilowatts (kW)",
            font: { family: "Inter", weight: "bold" },
          },
          grid: { color: "#f1f5f9" },
        },
        x: {
          grid: { display: false },
        },
      },
    },
  });
}

function updateChartScale(scale, button) {
  const parent = button.parentElement;
  parent
    .querySelectorAll("button")
    .forEach((btn) => btn.classList.remove("active"));
  button.classList.add("active");

  if (!balanceChartInstance) return;

  let labels = [];
  let usage = [];
  let solar = [];

  if (scale === "day") {
    labels = [
      "06:00 AM",
      "09:00 AM",
      "12:00 PM",
      "03:00 PM",
      "06:00 PM",
      "09:00 PM",
      "12:00 AM",
      "03:00 AM",
    ];
    usage = [1.2, 1.8, 2.4, 2.8, 3.5, 4.1, 2.2, 1.1];
    solar = [0.5, 3.2, 4.8, 4.2, 1.5, 0.0, 0.0, 0.0];
    triggerToast("Live Smart Meter historical stream initialized.");
  } else if (scale === "week") {
    labels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    usage = [18.2, 22.4, 19.5, 23.1, 24.8, 16.2, 15.1];
    solar = [22.0, 18.5, 25.4, 21.2, 12.0, 28.5, 29.0];
    triggerToast("Weekly smart telemetry aggregate compiled.");
  } else if (scale === "month") {
    labels = ["Week 1", "Week 2", "Week 3", "Week 4"];
    usage = [120, 134, 142, 115];
    solar = [145, 110, 165, 150];
    triggerToast("Monthly billing analytics aggregated.");
  }

  balanceChartInstance.config.data.labels = labels;
  balanceChartInstance.config.data.datasets[0].data = usage;
  balanceChartInstance.config.data.datasets[1].data = solar;
  balanceChartInstance.update();
}

function nextStep(stepNum) {
  document
    .querySelectorAll(".wizard-step")
    .forEach((step) => step.classList.remove("active"));
  document
    .querySelectorAll(".step-indicator")
    .forEach((ind) => ind.classList.remove("active"));

  document.getElementById(`step-${stepNum}`).classList.add("active");

  for (let i = 1; i <= 4; i++) {
    const indicator = document.getElementById(`indicator-${i}`);
    if (i < stepNum) {
      indicator.classList.add("completed");
      indicator.classList.remove("active");
    } else if (i === stepNum) {
      indicator.classList.remove("completed");
      indicator.classList.add("active");
    } else {
      indicator.classList.remove("completed", "active");
    }
  }
}

function prevStep(stepNum) {
  nextStep(stepNum);
}

function calculateTotalCarbon() {
  const transitMode = document.getElementById("calc-transit").value;
  const weeklyMiles = parseFloat(
    document.getElementById("calc-miles-range").value,
  );
  const annualFlights = parseFloat(
    document.getElementById("calc-flights-range").value,
  );
  const electricBill = parseFloat(
    document.getElementById("calc-electric-range").value,
  );
  const renewableSolar =
    document.querySelector('input[name="calc-solar-choice"]:checked').value ===
    "yes";
  const heatingFuel = document.getElementById("calc-heat").value;
  const dietType = document.getElementById("calc-diet").value;
  const compostActive =
    document.querySelector('input[name="calc-compost"]:checked').value ===
    "yes";
  const recyclingIntensity = document.getElementById("calc-recycle").value;

  let transitEmissions = 0;
  if (transitMode === "gas")
    transitEmissions = (weeklyMiles * 52 * 0.404) / 1000;
  else if (transitMode === "hybrid")
    transitEmissions = (weeklyMiles * 52 * 0.22) / 1000;
  else if (transitMode === "ev")
    transitEmissions = (weeklyMiles * 52 * 0.11) / 1000;
  else if (transitMode === "suv")
    transitEmissions = (weeklyMiles * 52 * 0.58) / 1000;

  const flightEmissions = annualFlights * 0.8;

  let energyEmissions = electricBill * 12 * 0.0035;
  if (renewableSolar) energyEmissions *= 0.15;

  let heatingEmissions = 2.2; // average
  if (heatingFuel === "pump") heatingEmissions = 0.5;
  else if (heatingFuel === "oil") heatingEmissions = 3.6;
  else if (heatingFuel === "electric") heatingEmissions = 2.8;

  let dietEmissions = 2.9;
  if (dietType === "average") dietEmissions = 1.9;
  else if (dietType === "poultry") dietEmissions = 1.3;
  else if (dietType === "vegetarian") dietEmissions = 1.1;
  else if (dietType === "vegan") dietEmissions = 0.7;

  let wasteEmissions = 0.8;
  if (compostActive) wasteEmissions -= 0.3;
  if (recyclingIntensity === "full") wasteEmissions -= 0.3;
  else if (recyclingIntensity === "some") wasteEmissions -= 0.1;

  const totalEmissions =
    transitEmissions +
    flightEmissions +
    energyEmissions +
    heatingEmissions +
    dietEmissions +
    wasteEmissions;

  document.getElementById("calc-total-co2").innerText =
    totalEmissions.toFixed(1);

  const barYour = document.getElementById("bar-your");
  const barYourVal = document.getElementById("bar-your-val");

  barYourVal.innerText = `${totalEmissions.toFixed(1)} Tons`;

  const percentage = Math.min(100, Math.round((totalEmissions / 20.0) * 100));
  barYour.style.width = `${percentage}%`;

  const gaugeFill = document.getElementById("gauge-fill");
  const offsetScale = Math.max(
    0,
    125 - Math.round((totalEmissions / 20.0) * 125),
  );
  gaugeFill.style.strokeDashoffset = offsetScale;

  if (totalEmissions <= 4.0) {
    gaugeFill.setAttribute("stroke", "#10b981");
    barYour.className = "progress-bar bg-success";
  } else if (totalEmissions <= 12.0) {
    gaugeFill.setAttribute("stroke", "#06b6d4");
    barYour.className = "progress-bar bg-info";
  } else {
    gaugeFill.setAttribute("stroke", "#ef4444");
    barYour.className = "progress-bar bg-danger";
  }

  const recContainer = document.getElementById("calc-recommendations");
  recContainer.innerHTML = "";

  if (transitEmissions > 2.5) {
    recContainer.innerHTML += `<li><strong>Transportation:</strong> Your vehicle mileage results in significant output. Consider upgrading to a hybrid/EV or incorporating light-rail/bus transits 2 days a week to slash <strong>~1.5 Tons</strong> annually.</li>`;
  }
  if (flightEmissions > 1.6) {
    recContainer.innerHTML += `<li><strong>Aviation:</strong> Flight segments dominate carbon footprints. Offsetting flights through certified Gold Standard renewable projects could diminish aviation loads.</li>`;
  }
  if (energyEmissions > 1.2 && !renewableSolar) {
    recContainer.innerHTML += `<li><strong>Household Renewables:</strong> Your electric load draws heavily from the regional coal/gas grids. Adopting rooftop Solar Panels can completely eliminate <strong>~2.0 Tons</strong> of carbon.</li>`;
  }
  if (heatingFuel === "gas" || heatingFuel === "oil") {
    recContainer.innerHTML += `<li><strong>Thermal efficiency:</strong> Conventional boiler furnaces burn fossil fuels directly. Transitioning to a high-efficiency Air-Source Heat Pump is the ultimate action to minimize heating carbon.</li>`;
  }
  if (dietEmissions > 1.5) {
    recContainer.innerHTML += `<li><strong>Diet habits:</strong> Meat processing, especially beef, uses substantial planetary feed and water. Going meatless or transitioning to plant proteins just 3 days a week saves <strong>~0.8 Tons</strong>.</li>`;
  }
  if (!compostActive) {
    recContainer.innerHTML += `<li><strong>Composting:</strong> Organic food waste decaying in deep landfills creates methane. Initiating a back-garden compost bin keeps carbon trapped locally.</li>`;
  }

  if (recContainer.innerHTML === "") {
    recContainer.innerHTML =
      "<li><strong>Carbon Footprint Excellent!</strong> Your current choices are aligned beautifully with high-efficiency standards. Continue maintaining these habits!</li>";
  }

  nextStep(4);
  triggerToast("Carbon Footprint profile generated successfully!");
}

function togglePlannerItem(index) {
  const items = document.querySelectorAll(
    "#planner-items-container .planner-item",
  );
  const clickedItem = items[index];
  const checkboxIcon = clickedItem.querySelector(".planner-checkbox i");

  const stateIndex = appState.plannerSelected.indexOf(index);

  if (stateIndex === -1) {
    appState.plannerSelected.push(index);
    clickedItem.classList.add("checked");
    checkboxIcon.classList.remove("d-none");
    triggerToast(
      `Added "${appState.plannerData[index].name}" to Green Action Plan.`,
    );
  } else {
    appState.plannerSelected.splice(stateIndex, 1);
    clickedItem.classList.remove("checked");
    checkboxIcon.classList.add("d-none");
    triggerToast(
      `Removed "${appState.plannerData[index].name}" from action planner.`,
    );
  }

  calculatePlannedImpact();
}

function calculatePlannedImpact() {
  let totalMoney = 0;
  let totalCO2 = 0;

  appState.plannerSelected.forEach((idx) => {
    totalMoney += appState.plannerData[idx].money;
    totalCO2 += appState.plannerData[idx].co2;
  });

  document.getElementById("plan-money-saved").innerText =
    `$${totalMoney.toLocaleString()}`;
  document.getElementById("plan-co2-saved").innerText =
    `${totalCO2.toLocaleString()} kg`;

  const treesEq = Math.round(totalCO2 / 22);
  document.getElementById("plan-trees-calc").innerHTML =
    `<i class="fa-solid fa-tree text-success me-1"></i> Equivalent to planting <strong>${treesEq}</strong> mature trees per year.`;
}

function saveEcoPlannerState() {
  if (appState.plannerSelected.length === 0) {
    triggerToast("Add at least one initiative first to save!", false);
    return;
  }

  localStorage.setItem(
    "ecopulse_planner_selected",
    JSON.stringify(appState.plannerSelected),
  );
  triggerToast(
    `Your plan with ${appState.plannerSelected.length} active initiatives has been saved locally!`,
  );
}

function handleContactSubmit(event) {
  event.preventDefault();

  const name = document.getElementById("contactName").value;
  const email = document.getElementById("contactEmail").value;
  const message = document.getElementById("contactMessage").value;

  if (!name || !email || !message) {
    triggerToast("Please fill out all required fields before sending.", false);
    return;
  }

  document.getElementById("contactForm").classList.add("d-none");

  document.getElementById("contactSuccess").classList.remove("d-none");

  triggerToast("Message sent successfully!");
}

function resetContactForm() {
  document.getElementById("contactForm").reset();
  document.getElementById("contactForm").classList.remove("d-none");
  document.getElementById("contactSuccess").classList.add("d-none");
}

function handleNewsletterSubmit(event) {
  event.preventDefault();
  const email = document.getElementById("newsletterEmail");

  if (email.value) {
    triggerToast(
      `Thank you! ${email.value} has been added to our green newsletter list.`,
    );
    email.value = "";
  }
}

function setupCommunityStatCounters() {
  let baseCO2 = 2481250;
  let baseMoney = 620312;
  let baseTrees = 103385;

  setInterval(() => {
    const addCO2 = Math.floor(Math.random() * 4) + 1;
    const addMoney = Math.floor(Math.random() * 2) + 1;

    baseCO2 += addCO2;
    baseMoney += addMoney;
    baseTrees = Math.round(baseCO2 / 24);

    const co2El = document.getElementById("comm-co2");
    const moneyEl = document.getElementById("comm-money");
    const treesEl = document.getElementById("comm-trees");

    if (co2El) co2El.innerText = baseCO2.toLocaleString();
    if (moneyEl) moneyEl.innerText = `$${baseMoney.toLocaleString()}`;
    if (treesEl) treesEl.innerText = baseTrees.toLocaleString();
  }, 3000);
}
