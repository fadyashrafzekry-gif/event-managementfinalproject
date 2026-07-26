document.addEventListener("DOMContentLoaded", () => {
    if (document.getElementById("eventSelect")) {
        loadEvents();
        setupFormListeners();
    }
});

let allEventsData = { defaults: [], custom: [] };

async function loadEvents() {
    try {
        const res = await fetch('/api/events');
        allEventsData = await res.json();

        const select = document.getElementById("eventSelect");
        select.innerHTML = '<option value="">-- Choose an Event --</option>';

        if (allEventsData.defaults) {
            allEventsData.defaults.forEach(ev => {
                select.innerHTML += `<option value="default_${ev.id}">${ev.name} (${ev.price})</option>`;
            });
        }

        if (allEventsData.custom) {
            allEventsData.custom.forEach(ev => {
                select.innerHTML += `<option value="custom_${ev.name}">${ev.name} - $${ev.price}</option>`;
            });
        }
    } catch (error) {
        console.error("Error loading events:", error);
    }
}

function setupFormListeners() {
    const select = document.getElementById("eventSelect");
    const form = document.getElementById("registrationForm");
    const dynamicFields = document.getElementById("dynamicFields");

    select.addEventListener("change", (e) => {
        const val = e.target.value;
        if (!val) {
            form.style.display = "none";
            return;
        }

        form.style.display = "block";
        dynamicFields.innerHTML = "";

        if (val === "default_sports") {
            dynamicFields.innerHTML = `
                <div class="mb-3">
                    <label class="form-label fw-bold">Select Sport</label>
                    <select id="sportChoice" class="form-select">
                        <option value="football">Football ($400)</option>
                        <option value="basketball">Basketball ($300)</option>
                        <option value="running">Running ($200)</option>
                        <option value="swimming">Swimming ($100)</option>
                    </select>
                </div>
                <div class="mb-3">
                    <label class="form-label fw-bold">Pay Now?</label>
                    <select id="payChoice" class="form-select">
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                    </select>
                </div>
            `;
        } else if (val === "default_art") {
            dynamicFields.innerHTML = `
                <div class="mb-3">
                    <label class="form-label fw-bold">Payment Status</label>
                    <select id="artPayment" class="form-select">
                        <option value="paid">Paid</option>
                        <option value="unpaid">Unpaid</option>
                    </select>
                </div>
            `;
        } else {
            dynamicFields.innerHTML = `
                <div class="mb-3">
                    <label class="form-label fw-bold">Pay Now?</label>
                    <select id="generalPay" class="form-select">
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                    </select>
                </div>
            `;
        }
    });

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const selectedVal = select.value;

        const payload = {
            name: document.getElementById("name").value,
            age: document.getElementById("age").value,
            user_id: document.getElementById("userId").value,
            phone: document.getElementById("phone").value,
        };

        let endpoint = "";

        if (selectedVal === "default_tech") {
            endpoint = "/api/register/tech";
            payload.pay_choice = document.getElementById("generalPay").value;
        } else if (selectedVal === "default_sports") {
            endpoint = "/api/register/sports";
            const sportPrices = { football: 400, basketball: 300, running: 200, swimming: 100 };
            const sport = document.getElementById("sportChoice").value;
            const paid = document.getElementById("payChoice").value;
            payload.sport = sport;
            payload.paid = paid;
            payload.amount = paid === "yes" ? sportPrices[sport] : 0;
        } else if (selectedVal === "default_art") {
            endpoint = "/api/register/art";
            const payStatus = document.getElementById("artPayment").value;
            if (payStatus === "unpaid") {
                showAlert("Please make payment first to complete Art event registration!", "danger");
                return;
            }
            payload.payment = payStatus;
        } else if (selectedVal.startsWith("custom_")) {
            endpoint = "/api/register/custom";
            const eventName = selectedVal.replace("custom_", "");
            const customEv = allEventsData.custom.find(c => c.name === eventName);
            const paid = document.getElementById("generalPay").value;
            payload.event = eventName;
            payload.paid = paid;
            payload.amount = paid === "yes" ? customEv.price : 0;
        }

        const res = await fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
        });

        const result = await res.json();
        showAlert(result.message, "success");
        form.reset();
        form.style.display = "none";
        select.value = "";
    });
}

function showAlert(msg, type) {
    const alertBox = document.getElementById("alertBox");
    alertBox.innerHTML = `<div class="alert alert-${type} alert-dismissible fade show">${msg}</div>`;
}

// Manager Authentication & Data Display Logic
async function authenticateManager() {
    const pwd = document.getElementById("managerPassword").value.trim();
    if (!pwd) {
        alert("Please enter a password!");
        return;
    }

    const dataRes = await fetch('/api/manager/data');
    const filesData = await dataRes.json();

    const urlParams = new URLSearchParams(window.location.search);
    const viewMode = urlParams.get('view');

    // 1. Full Access Password
    if (pwd === "0987654321") {
        document.getElementById("loginSection").style.display = "none";

        if (viewMode === 'events') {
            document.getElementById("manageEventsSection").style.display = "block";
            loadEventOptions();
        } else {
            document.getElementById("viewDataSection").style.display = "block";
            renderDataTables(filesData);
        }
        return;
    }

    // 2. File-Specific Password Check (Filename + "password")
    let matchedFile = null;
    for (const filename of Object.keys(filesData)) {
        if (pwd === filename + "password") {
            matchedFile = filename;
            break;
        }
    }

    if (matchedFile) {
        document.getElementById("loginSection").style.display = "none";
        document.getElementById("viewDataSection").style.display = "block";

        // Hide global download button and render only specific file
        document.getElementById("globalDownloadBtn").style.display = "none";
        const filteredData = { [matchedFile]: filesData[matchedFile] };
        renderDataTables(filteredData);
    } else {
        alert("Incorrect Password!");
    }
}

function renderDataTables(filesData) {
    const container = document.getElementById("tablesContainer");
    container.innerHTML = "";
    window.allExportData = filesData;

    for (const [filename, rows] of Object.entries(filesData)) {
        let tableHTML = `
            <div class="d-flex justify-content-between align-items-center mt-5 mb-2 pb-2 border-bottom border-secondary">
                <h5 class="text-primary fw-bold mb-0">📁 ${filename}</h5>
                <button onclick="downloadSingleFile('${filename}')" class="btn btn-sm btn-outline-success">
                    📥 Download ${filename}
                </button>
            </div>
        `;

        if (!rows || rows.length === 0) {
            tableHTML += `<p class="text-muted">No records found for this event.</p>`;
        } else {
            const keys = Object.keys(rows[0]);
            tableHTML += `<div class="table-responsive"><table class="table table-dark table-striped mt-2"><thead><tr>`;
            keys.forEach(k => tableHTML += `<th>${k}</th>`);
            tableHTML += `</tr></thead><tbody>`;
            rows.forEach(row => {
                tableHTML += `<tr>`;
                keys.forEach(k => tableHTML += `<td>${row[k]}</td>`);
                tableHTML += `</tr>`;
            });
            tableHTML += `</tbody></table></div>`;
        }
        container.innerHTML += tableHTML;
    }
}

// Download Only One Specific File (Excel / CSV)
function downloadSingleFile(filename) {
    const rows = window.allExportData[filename];
    if (!rows || rows.length === 0) {
        alert("No data available to download for this file!");
        return;
    }

    let csvContent = "data:text/csv;charset=utf-8,";
    const headers = Object.keys(rows[0]).join(",");
    csvContent += headers + "\n";

    rows.forEach(row => {
        const rowValues = Object.values(row).map(val => `"${val}"`).join(",");
        csvContent += rowValues + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `${filename.split('.')[0]}_data.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Download All Files Report
function exportToCSV() {
    if (!window.allExportData) return;

    let csvContent = "data:text/csv;charset=utf-8,";

    for (const [filename, rows] of Object.entries(window.allExportData)) {
        if (rows.length > 0) {
            csvContent += `=== ${filename} ===\n`;
            const headers = Object.keys(rows[0]).join(",");
            csvContent += headers + "\n";

            rows.forEach(row => {
                const rowValues = Object.values(row).map(val => `"${val}"`).join(",");
                csvContent += rowValues + "\n";
            });
            csvContent += "\n";
        }
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "all_events_participants_report.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Manage Events Functions
async function loadEventOptions() {
    const res = await fetch('/api/events');
    const data = await res.json();
    const deleteSelect = document.getElementById("deleteEventSelect");
    deleteSelect.innerHTML = '<option value="">-- Select Event to Remove --</option>';

    data.defaults.forEach(ev => {
        deleteSelect.innerHTML += `<option value="default_${ev.name}">${ev.name} (Default)</option>`;
    });
    data.custom.forEach(ev => {
        deleteSelect.innerHTML += `<option value="custom_${ev.name}">${ev.name} (Custom)</option>`;
    });
}

async function addNewEvent() {
    const name = document.getElementById("newEventName").value;
    const price = document.getElementById("newEventPrice").value;

    if (!name || !price) {
        alert("Please fill in all fields");
        return;
    }

    await fetch('/api/manager/add-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, price })
    });

    alert("Event Added Successfully!");
    document.getElementById("newEventName").value = "";
    document.getElementById("newEventPrice").value = "";
    loadEventOptions();
}

async function deleteSelectedEvent() {
    const val = document.getElementById("deleteEventSelect").value;
    if (!val) return;

    const [type, name] = val.split('_');
    await fetch('/api/manager/delete-event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name })
    });

    alert("Event Deleted!");
    loadEventOptions();
}