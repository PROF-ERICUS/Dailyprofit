
import { supabase } from './supabase.js';

const money = amount =>
    'GH₵ ' + Number(amount || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

let profitChart;
let profitRealtime;
let dashboardLoading = false;

// ======================================
// LOAD ADMIN DASHBOARD
// ======================================

async function loadDashboard() {

    if (dashboardLoading) return;

    dashboardLoading = true;

    try {

        // AUTHENTICATION
        const { data: authData, error: authError } =
            await supabase.auth.getUser();

        if (authError || !authData.user) {
            window.location.href = 'index.html';
            return;
        }

        const user = authData.user;

        // GET USER PROFILE
        const { data: profile, error: profileError } =
            await supabase
                .from('profiles')
                .select('full_name, role, is_active')
                .eq('id', user.id)
                .single();

        if (profileError || !profile || !profile.is_active) {

            await supabase.auth.signOut();

            window.location.href = 'index.html';

            return;
        }

        // DISPLAY USER INFORMATION
        document.getElementById('userName').textContent =
            profile.full_name;

        document.getElementById('userRole').textContent =
            profile.role;

        // STAFF PERMISSIONS
        if (profile.role !== 'admin') {

            document.getElementById('staffLink').style.display = 'none';

            document.getElementById('reportsLink').style.display = 'none';

        }

        // ======================================
        // FETCH PROFIT RECORDS
        // ======================================

        let query = supabase
            .from('profit_records')
            .select(`
                id,
                profit_amount,
                profit_date,
                description,
                created_by,
                staff_member_id,

                profiles!profit_records_created_by_profiles_fkey (
                    full_name
                ),

                staff_members!profit_records_staff_member_id_fkey (
                    full_name
                )
            `)
            .order('profit_date', { ascending: false });

        // STAFF SEE THEIR OWN RECORDS
        if (profile.role !== 'admin') {

            query = query.eq('created_by', user.id);

        }

        const { data: records, error } = await query;

        if (error) {

            console.error('Dashboard error:', error);

            alert('Unable to load profit records: ' + error.message);

            return;
        }

        const profits = records || [];

        // ======================================
        // DATE CONFIGURATION
        // ======================================

        const today = new Date();

        const todayString = localDate(today);

        const currentMonth = todayString.slice(0, 7);

        const monthStart = currentMonth + '-01';

        const first15DaysEnd = currentMonth + '-15';

        // LAST DAY OF CURRENT MONTH
        const lastDayOfMonth =
            new Date(today.getFullYear(), today.getMonth() + 1, 0)
                .getDate();

        const secondHalfStart = currentMonth + '-16';

        const secondHalfEnd =
            currentMonth + '-' +
            String(lastDayOfMonth).padStart(2, '0');

        // ======================================
        // TODAY'S PROFIT
        // ======================================

        const todayProfit = profits
            .filter(r => r.profit_date === todayString)
            .reduce((sum, r) =>
                sum + Number(r.profit_amount), 0
            );

        // ======================================
        // CUMULATIVE PROFIT
        // ======================================

        const totalProfit = profits.reduce(
            (sum, r) => sum + Number(r.profit_amount), 0
        );

        // ======================================
        // MONTHLY PROFIT
        // ======================================

        const monthlyProfit = profits
            .filter(r =>
                r.profit_date >= monthStart &&
                r.profit_date <= todayString
            )
            .reduce((sum, r) =>
                sum + Number(r.profit_amount), 0
            );

        // ======================================
        // FIRST 15 DAYS COMMISSION
        // 1ST - 15TH
        // ======================================

        const first15DaysProfit = profits
            .filter(r =>
                r.profit_date >= monthStart &&
                r.profit_date <= first15DaysEnd &&
                r.profit_date <= todayString
            )
            .reduce((sum, r) =>
                sum + Number(r.profit_amount), 0
            );

        // ======================================
        // SECOND HALF COMMISSION
        // 16TH - LAST DAY
        // ======================================

        const secondHalfProfit = profits
            .filter(r =>
                r.profit_date >= secondHalfStart &&
                r.profit_date <= secondHalfEnd &&
                r.profit_date <= todayString
            )
            .reduce((sum, r) =>
                sum + Number(r.profit_amount), 0
            );

        // ======================================
        // DAILY PROFIT TOTALS
        // ======================================

        const dailyTotals = {};

        profits.forEach(record => {

            dailyTotals[record.profit_date] =
                (dailyTotals[record.profit_date] || 0) +
                Number(record.profit_amount);

        });

        // ======================================
        // BEST PROFIT DAY
        // ======================================

        const bestDay = Object.entries(dailyTotals)
            .sort((a, b) => b[1] - a[1])[0];

        // ======================================
        // UPDATE SUMMARY CARDS
        // ======================================

        document.getElementById('todayProfit').textContent =
            money(todayProfit);

        document.getElementById('totalProfit').textContent =
            money(totalProfit);

        document.getElementById('monthlyProfit').textContent =
            money(monthlyProfit);

        document.getElementById('bestProfit').textContent =
            money(bestDay?.[1] || 0);

        document.getElementById('bestDate').textContent =
            bestDay ? formatDate(bestDay[0]) : 'No records yet';

        // ======================================
        // FIRST 15 DAYS CARD
        // ======================================

        const first15Element =
            document.getElementById('first15DaysProfit');

        if (first15Element) {

            first15Element.textContent =
                money(first15DaysProfit);

        }

        const commissionPeriod =
            document.getElementById('commissionPeriod');

        if (commissionPeriod) {

            commissionPeriod.textContent =
                `1st – 15th ${today.toLocaleDateString('en-GH', {
                    month: 'long',
                    year: 'numeric'
                })}`;

        }

        // ======================================
        // SECOND HALF CARD
        // ======================================

        const secondHalfElement =
            document.getElementById('secondHalfProfit');

        if (secondHalfElement) {

            secondHalfElement.textContent =
                money(secondHalfProfit);

        }

        const secondCommissionPeriod =
            document.getElementById('secondCommissionPeriod');

        if (secondCommissionPeriod) {

            secondCommissionPeriod.textContent =
                `16th – ${lastDayOfMonth} ${today.toLocaleDateString('en-GH', {
                    month: 'long',
                    year: 'numeric'
                })}`;

        }

        // ======================================
        // UPDATE RECENT RECORDS
        // ======================================

        renderRecords(profits.slice(0, 10));

        // ======================================
        // UPDATE CHART
        // ======================================

        renderChart(dailyTotals);

    } catch (error) {

        console.error('Dashboard loading error:', error);

    } finally {

        dashboardLoading = false;

    }

}

// ======================================
// DATE FUNCTIONS
// ======================================

function localDate(date) {

    const year = date.getFullYear();

    const month = String(date.getMonth() + 1).padStart(2, '0');

    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;

}

function formatDate(date) {

    return new Date(date + 'T12:00:00').toLocaleDateString(
        'en-GH',
        {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        }
    );

}

// ======================================
// GET STAFF NAME
// ======================================

function getStaffName(record) {

    return (
        record.staff_members?.full_name ||
        record.profiles?.full_name ||
        'Unknown Staff'
    );

}

// ======================================
// DISPLAY RECENT PROFIT RECORDS
// ======================================

function renderRecords(records) {

    const tbody = document.getElementById('recentRecords');

    if (!records.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="4">No profit records yet.</td>
            </tr>
        `;

        return;
    }

    tbody.innerHTML = records.map(record => `

        <tr>

            <td>${formatDate(record.profit_date)}</td>

            <td>${escapeHTML(getStaffName(record))}</td>

            <td>${escapeHTML(record.description || '-')}</td>

            <td>
                <strong>${money(record.profit_amount)}</strong>
            </td>

        </tr>

    `).join('');

}

// ======================================
// HTML SECURITY
// ======================================

function escapeHTML(value) {

    return String(value).replace(/[&<>"']/g, char => ({

        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'

    })[char]);

}

// ======================================
// PROFIT CHART
// ======================================

function renderChart(dailyTotals) {

    const dates = [];

    for (let i = 6; i >= 0; i--) {

        const date = new Date();

        date.setDate(date.getDate() - i);

        dates.push(localDate(date));

    }

    const values = dates.map(date => dailyTotals[date] || 0);

    const ctx = document.getElementById('profitChart');

    if (profitChart) {

        profitChart.destroy();

    }

    profitChart = new Chart(ctx, {

        type: 'bar',

        data: {

            labels: dates.map(formatDate),

            datasets: [{

                label: 'Daily Profit (GH₵)',

                data: values,

                backgroundColor: '#167d64',

                borderRadius: 6

            }]

        },

        options: {

            responsive: true,

            maintainAspectRatio: true,

            plugins: {

                legend: {
                    display: false
                }

            },

            scales: {

                y: {
                    beginAtZero: true
                }

            }

        }

    });

}

// ======================================
// RESPONSIVE COLLAPSIBLE SIDEBAR
// ======================================

const sidebarToggle =
    document.getElementById('sidebarToggle');

const sidebarOverlay =
    document.getElementById('sidebarOverlay');

const sidebar =
    document.getElementById('mainSidebar');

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

// TOGGLE SIDEBAR
if (sidebarToggle) {

    sidebarToggle.addEventListener('click', () => {

        if (document.body.classList.contains('sidebar-open')) {

            closeSidebar();

        } else {

            openSidebar();

        }

    });

}

// CLOSE WHEN OVERLAY IS CLICKED
if (sidebarOverlay) {

    sidebarOverlay.addEventListener('click', closeSidebar);

}

// CLOSE WHEN NAVIGATION LINK IS SELECTED
if (sidebar) {

    sidebar.querySelectorAll('nav a').forEach(link => {

        link.addEventListener('click', closeSidebar);

    });

}

// CLOSE WHEN ESCAPE IS PRESSED
document.addEventListener('keydown', event => {

    if (event.key === 'Escape') {

        closeSidebar();

    }

});

// CLOSE SIDEBAR WHEN RESIZING TO DESKTOP
window.addEventListener('resize', () => {

    if (window.innerWidth > 768) {

        closeSidebar();

    }

});

// ======================================
// ADMIN LOGOUT
// ======================================

document.getElementById('logoutButton').addEventListener(
    'click',
    async () => {

        await supabase.auth.signOut();

        window.location.href = 'index.html';

    }
);

// ======================================
// SUPABASE REALTIME
// ======================================

function startProfitRealtime() {

    profitRealtime = supabase

        .channel('admin-live-profit-updates')

        .on(

            'postgres_changes',

            {

                event: '*',

                schema: 'public',

                table: 'profit_records'

            },

            async () => {

                await loadDashboard();

            }

        )

        .subscribe(status => {

            console.log('Profit Realtime status:', status);

        });

}

// ======================================
// START DASHBOARD
// ======================================

loadDashboard();

startProfitRealtime();

// ======================================
// CLEAN UP REALTIME
// ======================================

window.addEventListener('beforeunload', () => {

    if (profitRealtime) {

        supabase.removeChannel(profitRealtime);

    }

});
