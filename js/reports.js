
import { supabase } from './supabase.js';

let currentRecords = [];
let currentPeriod = 'monthly';
let reportChart = null;

// ======================================
// CURRENCY FORMATTER
// ======================================

const money = value =>
    'GH₵ ' + Number(value || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

// ======================================
// RESPONSIVE COLLAPSIBLE SIDEBAR
// ======================================

const sidebarToggle = document.getElementById('sidebarToggle');
const sidebarOverlay = document.getElementById('sidebarOverlay');
const sidebar = document.getElementById('mainSidebar');

function openSidebar() {
    document.body.classList.add('sidebar-open');

    if (sidebarToggle) {
        sidebarToggle.setAttribute('aria-expanded', 'true');
        sidebarToggle.setAttribute(
            'aria-label',
            'Close navigation menu'
        );
        sidebarToggle.textContent = '✕';
    }
}

function closeSidebar() {
    document.body.classList.remove('sidebar-open');

    if (sidebarToggle) {
        sidebarToggle.setAttribute('aria-expanded', 'false');
        sidebarToggle.setAttribute(
            'aria-label',
            'Open navigation menu'
        );
        sidebarToggle.textContent = '☰';
    }
}

if (sidebarToggle) {
    sidebarToggle.addEventListener('click', () => {
        if (document.body.classList.contains('sidebar-open')) {
            closeSidebar();
        } else {
            openSidebar();
        }
    });
}

if (sidebarOverlay) {
    sidebarOverlay.addEventListener('click', closeSidebar);
}

if (sidebar) {
    sidebar.querySelectorAll('nav a').forEach(link => {
        link.addEventListener('click', closeSidebar);
    });
}

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
        closeSidebar();
    }
});

window.addEventListener('resize', () => {
    if (window.innerWidth > 768) {
        closeSidebar();
    }
});

// ======================================
// GENERAL FUNCTIONS
// ======================================

function localDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');

    return `${y}-${m}-${d}`;
}

function formatDate(value) {
    return new Date(value + 'T12:00:00').toLocaleDateString(
        'en-GH',
        { day: 'numeric', month: 'short', year: 'numeric' }
    );
}

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

// Support both name-only and authenticated staff records
function getStaffName(record) {
    return (
        record.staff_members?.full_name ||
        record.profiles?.full_name ||
        'Unknown Staff'
    );
}

function getStaffKey(record) {
    return record.staff_member_id
        ? `staff-${record.staff_member_id}`
        : record.created_by
            ? `user-${record.created_by}`
            : `unknown-${record.id}`;
}

// ======================================
// REPORT PERIOD
// ======================================

function getPeriodRange(period, selectedDate) {
    const date = new Date(selectedDate + 'T12:00:00');
    let start = null;
    let end = localDate(date);

    if (period === 'daily') {
        start = end;
    }

    if (period === 'weekly') {
        const day = date.getDay();
        const diff = day === 0 ? -6 : 1 - day;

        const monday = new Date(date);
        monday.setDate(date.getDate() + diff);

        const sunday = new Date(monday);
        sunday.setDate(monday.getDate() + 6);

        start = localDate(monday);
        end = localDate(sunday);
    }

    if (period === 'monthly') {
        start = `${date.getFullYear()}-${String(
            date.getMonth() + 1
        ).padStart(2, '0')}-01`;

        end = localDate(
            new Date(date.getFullYear(), date.getMonth() + 1, 0)
        );
    }

    if (period === 'yearly') {
        start = `${date.getFullYear()}-01-01`;
        end = `${date.getFullYear()}-12-31`;
    }

    return { start, end };
}

// ======================================
// ADMIN AUTHENTICATION
// ======================================

async function initializeReports() {
    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = 'index.html';
        return;
    }

    const { data: profile, error } = await supabase
        .from('profiles')
        .select('full_name, role, is_active')
        .eq('id', authData.user.id)
        .single();

    if (error || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
        return;
    }

    if (profile.role !== 'admin') {
        alert('Administrator access is required for reports.');
        window.location.href = 'dashboard.html';
        return;
    }

    document.getElementById('userName').textContent =
        profile.full_name;

    document.getElementById('userRole').textContent =
        profile.role;

    document.getElementById('reportDate').value =
        localDate(new Date());

    await generateReport();
}

// ======================================
// FETCH ALL PROFIT RECORDS
// ======================================

async function fetchAllRecords() {
    let records = [];
    let start = 0;
    const pageSize = 1000;

    while (true) {
        const { data, error } = await supabase
            .from('profit_records')
            .select(`
                id,
                profit_amount,
                profit_date,
                description,
                created_by,
                staff_member_id,
                created_at,
                profiles!profit_records_created_by_profiles_fkey (
                    full_name
                ),
                staff_members!profit_records_staff_member_id_fkey (
                    full_name
                )
            `)
            .order('profit_date', { ascending: true })
            .order('created_at', { ascending: true })
            .range(start, start + pageSize - 1);

        if (error) throw error;

        records = records.concat(data || []);

        if (!data || data.length < pageSize) break;

        start += pageSize;
    }

    return records;
}

// ======================================
// GENERATE REPORT
// ======================================

async function generateReport() {
    const message = document.getElementById('reportMessage');
    const generateButton = document.getElementById('generateReport');

    message.textContent = 'Generating report...';

    if (generateButton) {
        generateButton.disabled = true;
        generateButton.textContent = 'Generating...';
    }

    try {
        const period = document.getElementById('reportPeriod').value;
        const selectedDate = document.getElementById('reportDate').value;

        if (!selectedDate) {
            throw new Error('Please select a report date.');
        }

        currentPeriod = period;

        const allRecords = await fetchAllRecords();
        const range = getPeriodRange(period, selectedDate);

        currentRecords = allRecords.filter(record => {
            if (!range.start) return true;

            return record.profit_date >= range.start &&
                   record.profit_date <= range.end;
        });

        calculateSummary();
        renderDailyBreakdown();
        renderStaffPerformance();
        renderChart();

        message.textContent = '';

    } catch (error) {
        console.error(error);

        message.textContent =
            'Unable to generate report: ' + error.message;

    } finally {
        if (generateButton) {
            generateButton.disabled = false;
            generateButton.textContent = 'Generate Report';
        }
    }
}

// ======================================
// SUMMARY CALCULATIONS
// ======================================

function calculateSummary() {
    const total = currentRecords.reduce(
        (sum, record) =>
            sum + Number(record.profit_amount),
        0
    );

    const dailyTotals = {};

    currentRecords.forEach(record => {
        const date = record.profit_date;

        dailyTotals[date] =
            (dailyTotals[date] || 0) +
            Number(record.profit_amount);
    });

    const days = Object.entries(dailyTotals);

    const bestDay = [...days].sort((a, b) => b[1] - a[1])[0];

    const average = days.length ? total / days.length : 0;

    document.getElementById('periodProfit').textContent =
        money(total);

    document.getElementById('periodEntries').textContent =
        currentRecords.length.toLocaleString();

    document.getElementById('bestDayProfit').textContent =
        money(bestDay?.[1] || 0);

    document.getElementById('bestDayDate').textContent =
        bestDay ? formatDate(bestDay[0]) : 'No records yet';

    document.getElementById('averageProfit').textContent =
        money(average);
}

// ======================================
// DAILY BREAKDOWN
// ======================================

function renderDailyBreakdown() {
    const tbody = document.getElementById('dailyBreakdown');

    const groups = {};

    currentRecords.forEach(record => {
        const date = record.profit_date;

        if (!groups[date]) {
            groups[date] = {
                count: 0,
                total: 0
            };
        }

        groups[date].count++;
        groups[date].total += Number(record.profit_amount);
    });

    const dates = Object.keys(groups).sort((a, b) =>
        b.localeCompare(a)
    );

    if (!dates.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="3">No profit records for this period.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = dates.map(date => `
        <tr>
            <td>${formatDate(date)}</td>
            <td>${groups[date].count}</td>
            <td><strong>${money(groups[date].total)}</strong></td>
        </tr>
    `).join('');
}

// ======================================
// STAFF PERFORMANCE
// ======================================

function renderStaffPerformance() {
    const tbody = document.getElementById('staffPerformance');

    const staffTotals = {};

    currentRecords.forEach(record => {
        const key = getStaffKey(record);
        const name = getStaffName(record);

        if (!staffTotals[key]) {
            staffTotals[key] = {
                name,
                total: 0,
                entries: 0
            };
        }

        staffTotals[key].total += Number(record.profit_amount);
        staffTotals[key].entries++;
    });

    const ranking = Object.values(staffTotals)
        .sort((a, b) => b.total - a.total);

    if (!ranking.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="2">No staff records available.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = ranking.map((staff, index) => `
        <tr>
            <td>
                <strong>${index + 1}. ${escapeHTML(staff.name)}</strong>
                <small> (${staff.entries} entries)</small>
            </td>
            <td>${money(staff.total)}</td>
        </tr>
    `).join('');
}

// ======================================
// PROFIT CHART
// ======================================

// ======================================
// RESPONSIVE PROFIT PERFORMANCE CHART
// ======================================

function renderChart() {
    const canvas = document.getElementById('reportChart');

    if (!canvas) return;

    const grouped = {};

    currentRecords.forEach(record => {
        let key = record.profit_date;

        if (
            currentPeriod === 'yearly' ||
            currentPeriod === 'all'
        ) {
            key = record.profit_date.slice(0, 7);
        }

        grouped[key] = (grouped[key] || 0) +
            Number(record.profit_amount);
    });

    const labels = Object.keys(grouped).sort();

    const formattedLabels = labels.map(label => {
        if (label.length === 7) {
            return new Date(label + '-15T12:00:00')
                .toLocaleDateString('en-GH', {
                    month: 'short',
                    year: 'numeric'
                });
        }

        return new Date(label + 'T12:00:00')
            .toLocaleDateString('en-GH', {
                day: 'numeric',
                month: 'short'
            });
    });

    if (reportChart) {
        reportChart.destroy();
        reportChart = null;
    }

    reportChart = new Chart(canvas, {
        type: 'bar',

        data: {
            labels: formattedLabels,

            datasets: [{
                label: 'Profit (GH₵)',
                data: labels.map(label => grouped[label]),
                backgroundColor: '#167d64',
                borderRadius: 5,
                maxBarThickness: 45,
                minBarLength: 3
            }]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            layout: {
                padding: {
                    top: 10,
                    bottom: 5,
                    left: 5,
                    right: 10
                }
            },

            plugins: {
                legend: {
                    display: false
                },

                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return 'GH₵ ' +
                                Number(context.raw).toLocaleString(
                                    'en-GH',
                                    {
                                        minimumFractionDigits: 2,
                                        maximumFractionDigits: 2
                                    }
                                );
                        }
                    }
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        autoSkip: true,
                        maxTicksLimit: 7,
                        maxRotation: 45,
                        minRotation: 0,
                        font: {
                            size: 10
                        }
                    }
                },

                y: {
                    beginAtZero: true,

                    ticks: {
                        maxTicksLimit: 6,
                        font: {
                            size: 10
                        },

                        callback: function(value) {
                            return 'GH₵ ' +
                                Number(value).toLocaleString('en-GH');
                        }
                    }
                }
            }
        }
    });
}


// ======================================
// EXPORT CSV
// ======================================

function exportCSV() {
    if (!currentRecords.length) {
        document.getElementById('reportMessage').textContent =
            'No records available to export.';
        return;
    }

    const rows = [
        ['Date', 'Staff Member', 'Description', 'Profit (GH₵)']
    ];

    currentRecords.forEach(record => {
        rows.push([
            record.profit_date,
            getStaffName(record),
            record.description || '',
            Number(record.profit_amount).toFixed(2)
        ]);
    });

    const csv = rows.map(row =>
        row.map(value =>
            '"' + String(value).replace(/"/g, '""') + '"'
        ).join(',')
    ).join('\r\n');

    const blob = new Blob(
        ['\uFEFF' + csv],
        { type: 'text/csv;charset=utf-8;' }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = `profit-report-${currentPeriod}.csv`;
    link.click();

    URL.revokeObjectURL(url);
}

// ======================================
// EVENT LISTENERS
// ======================================

document.getElementById('generateReport')
    .addEventListener('click', generateReport);

document.getElementById('reportPeriod')
    .addEventListener('change', generateReport);

document.getElementById('exportReport')
    .addEventListener('click', exportCSV);

document.getElementById('logoutButton')
    .addEventListener('click', async () => {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
    });

// ======================================
// START REPORTS
// ======================================

initializeReports();
