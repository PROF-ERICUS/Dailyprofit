
import { supabase } from './supabase.js';

const money = amount =>
    'GH₵ ' + Number(amount || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

let profitChart;
let profitRealtime;

// ======================================
// LOAD ADMIN DASHBOARD
// ======================================

async function loadDashboard() {
    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = 'index.html';
        return;
    }

    const user = authData.user;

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

    document.getElementById('userName').textContent =
        profile.full_name;

    document.getElementById('userRole').textContent =
        profile.role;

    if (profile.role !== 'admin') {
        document.getElementById('staffLink').style.display = 'none';
        document.getElementById('reportsLink').style.display = 'none';
    }

    // Retrieve both authenticated and name-only staff records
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

    // Regular authenticated staff see only their own records.
    // Administrators see all records, including name-only staff entries.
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
    // CALCULATE PROFIT TOTALS
    // ======================================

    const today = new Date();
    const todayString = localDate(today);
    const monthStart = todayString.slice(0, 7) + '-01';

    const todayProfit = profits
        .filter(r => r.profit_date === todayString)
        .reduce((sum, r) => sum + Number(r.profit_amount), 0);

    const totalProfit = profits.reduce(
        (sum, r) => sum + Number(r.profit_amount), 0
    );

    const monthlyProfit = profits
        .filter(r =>
            r.profit_date >= monthStart &&
            r.profit_date <= todayString
        )
        .reduce((sum, r) => sum + Number(r.profit_amount), 0);

    // ======================================
    // CALCULATE DAILY TOTALS
    // ======================================

    const dailyTotals = {};

    profits.forEach(r => {
        dailyTotals[r.profit_date] =
            (dailyTotals[r.profit_date] || 0) +
            Number(r.profit_amount);
    });

    const bestDay = Object.entries(dailyTotals)
        .sort((a, b) => b[1] - a[1])[0];

    // ======================================
    // UPDATE DASHBOARD CARDS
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
    // UPDATE RECENT RECORDS AND CHART
    // ======================================

    renderRecords(profits.slice(0, 10));
    renderChart(dailyTotals);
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
        { day: 'numeric', month: 'short', year: 'numeric' }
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
            async (payload) => {
                console.log('Profit record changed:', payload);

                // Reload dashboard data without refreshing browser
                await loadDashboard();
            }
        )
        .subscribe((status) => {
            console.log('Profit Realtime status:', status);
        });
}

// ======================================
// START DASHBOARD
// ======================================

loadDashboard();
startProfitRealtime();

// Clean up Realtime subscription
window.addEventListener('beforeunload', () => {
    if (profitRealtime) {
        supabase.removeChannel(profitRealtime);
    }
});
