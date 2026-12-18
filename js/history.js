
import { supabase } from './supabase.js';

let allRecords = [];
let filteredRecords = [];

const money = amount =>
    'GH₵ ' + Number(amount || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

function formatDate(date) {
    if (!date) return '-';

    return new Date(date + 'T12:00:00').toLocaleDateString(
        'en-GH',
        { day: 'numeric', month: 'short', year: 'numeric' }
    );
}

// Get name from either staff_members or profiles
function getStaffName(record) {
    return (
        record.staff_members?.full_name ||
        record.profiles?.full_name ||
        'Unknown Staff'
    );
}

function showError(message) {
    const historyMessage = document.getElementById('historyMessage');

    if (historyMessage) {
        historyMessage.textContent = message;
    }
}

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
// INITIALIZE HISTORY
// ======================================

async function initializeHistory() {
    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = 'index.html';
        return;
    }

    const { data: profile, error: profileError } =
        await supabase
            .from('profiles')
            .select('full_name, role, is_active')
            .eq('id', authData.user.id)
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
        const staffLink = document.getElementById('staffLink');
        const reportsLink = document.getElementById('reportsLink');

        if (staffLink) staffLink.style.display = 'none';
        if (reportsLink) reportsLink.style.display = 'none';
    }

    await loadRecords(profile.role, authData.user.id);
}

// ======================================
// LOAD PROFIT RECORDS
// ======================================

async function loadRecords(role, userId) {
    const tbody = document.getElementById('historyTable');

    tbody.innerHTML = `
        <tr><td colspan="5">Loading profit records...</td></tr>
    `;

    let query = supabase
        .from('profit_records')
        .select(`
            id,
            profit_amount,
            profit_date,
            description,
            created_at,
            created_by,
            staff_member_id,
            profiles!profit_records_created_by_profiles_fkey (
                full_name
            ),
            staff_members!profit_records_staff_member_id_fkey (
                full_name
            )
        `)
        .order('profit_date', { ascending: false })
        .order('created_at', { ascending: false });

    // Staff only see their own authenticated records.
    // Admins see all records, including name-only staff submissions.
    if (role !== 'admin') {
        query = query.eq('created_by', userId);
    }

    const { data, error } = await query;

    if (error) {
        console.error(error);
        showError('Unable to load records: ' + error.message);

        tbody.innerHTML = `
            <tr><td colspan="5">Unable to load records.</td></tr>
        `;
        return;
    }

    allRecords = data || [];
    applyFilters();
}

// ======================================
// FILTER RECORDS
// ======================================

function applyFilters() {
    const search = document
        .getElementById('searchInput')
        .value.trim().toLowerCase();

    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;

    filteredRecords = allRecords.filter(record => {
        const staffName = getStaffName(record);
        const description = record.description || '';

        const matchesSearch =
            staffName.toLowerCase().includes(search) ||
            description.toLowerCase().includes(search);

        const matchesStart =
            !startDate || record.profit_date >= startDate;

        const matchesEnd =
            !endDate || record.profit_date <= endDate;

        return matchesSearch && matchesStart && matchesEnd;
    });

    renderHistory();
}

// ======================================
// DISPLAY HISTORY
// ======================================

function renderHistory() {
    const tbody = document.getElementById('historyTable');

    const total = filteredRecords.reduce(
        (sum, record) => sum + Number(record.profit_amount),
        0
    );

    const highest = filteredRecords.reduce(
        (max, record) =>
            Math.max(max, Number(record.profit_amount)),
        0
    );

    document.getElementById('filteredTotal').textContent =
        money(total);

    document.getElementById('highestEntry').textContent =
        money(highest);

    document.getElementById('recordCount').textContent =
        `${filteredRecords.length} records`;

    if (!filteredRecords.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="5">No matching profit records found.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filteredRecords.map(record => {
        const staffName = getStaffName(record);

        const recordedOn = record.created_at
            ? new Date(record.created_at).toLocaleString('en-GH')
            : '-';

        return `
            <tr>
                <td>${formatDate(record.profit_date)}</td>
                <td>${escapeHTML(staffName)}</td>
                <td>${escapeHTML(record.description || '-')}</td>
                <td>
                    <strong>${money(record.profit_amount)}</strong>
                </td>
                <td>${escapeHTML(recordedOn)}</td>
            </tr>
        `;
    }).join('');
}

// ======================================
// EXPORT CSV
// ======================================

function exportCSV() {
    if (!filteredRecords.length) {
        showError('There are no records to export.');
        return;
    }

    const rows = [
        [
            'Date',
            'Staff Member',
            'Description',
            'Profit Amount (GH₵)',
            'Recorded On'
        ]
    ];

    filteredRecords.forEach(record => {
        rows.push([
            record.profit_date,
            getStaffName(record),
            record.description || '',
            Number(record.profit_amount).toFixed(2),
            record.created_at || ''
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
    link.download = 'profit-history.csv';
    link.click();

    URL.revokeObjectURL(url);
}

// ======================================
// EVENT LISTENERS
// ======================================

document.getElementById('filterButton')
    .addEventListener('click', applyFilters);

document.getElementById('searchInput')
    .addEventListener('input', applyFilters);

document.getElementById('clearFilters')
    .addEventListener('click', () => {
        document.getElementById('searchInput').value = '';
        document.getElementById('startDate').value = '';
        document.getElementById('endDate').value = '';

        applyFilters();
        showError('');
    });

document.getElementById('exportCSV')
    .addEventListener('click', exportCSV);

document.getElementById('logoutButton')
    .addEventListener('click', async () => {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
    });

// ======================================
// START
// ======================================

initializeHistory();
