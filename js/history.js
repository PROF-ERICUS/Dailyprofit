
import { supabase } from './supabase.js';

let allRecords = [];
let filteredRecords = [];

let currentUserId = null;
let currentUserRole = null;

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
        historyMessage.style.color = '#c0392b';
    }
}

function showSuccess(message) {
    const historyMessage = document.getElementById('historyMessage');

    if (historyMessage) {
        historyMessage.textContent = message;
        historyMessage.style.color = '#167d64';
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
        closeEditModal();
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

    currentUserId = authData.user.id;

    const { data: profile, error: profileError } =
        await supabase
            .from('profiles')
            .select('full_name, role, is_active')
            .eq('id', currentUserId)
            .single();

    if (profileError || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
        return;
    }

    currentUserRole = profile.role;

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

    await loadRecords(profile.role, currentUserId);
}

// ======================================
// LOAD PROFIT RECORDS
// ======================================

async function loadRecords(role, userId) {
    const tbody = document.getElementById('historyTable');

    tbody.innerHTML = `
        <tr><td colspan="6">Loading profit records...</td></tr>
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
            <tr><td colspan="6">Unable to load records.</td></tr>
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
// RECORD ACTION PERMISSIONS
// ======================================

function canManageRecord(record) {
    if (currentUserRole === 'admin') {
        return true;
    }

    return record.created_by === currentUserId;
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
                <td colspan="6">No matching profit records found.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filteredRecords.map(record => {
        const staffName = getStaffName(record);

        const recordedOn = record.created_at
            ? new Date(record.created_at).toLocaleString('en-GH')
            : '-';

        const actions = canManageRecord(record)
            ? `
                <div class="record-actions">
                    <button
                        type="button"
                        class="edit-record-btn"
                        data-action="edit"
                        data-record-id="${escapeHTML(record.id)}"
                    >
                        Edit
                    </button>

                    <button
                        type="button"
                        class="delete-record-btn"
                        data-action="delete"
                        data-record-id="${escapeHTML(record.id)}"
                    >
                        Delete
                    </button>
                </div>
            `
            : '<span>-</span>';

        return `
            <tr>
                <td>${formatDate(record.profit_date)}</td>

                <td>${escapeHTML(staffName)}</td>

                <td>${escapeHTML(record.description || '-')}</td>

                <td>
                    <strong>${money(record.profit_amount)}</strong>
                </td>

                <td>${escapeHTML(recordedOn)}</td>

                <td>${actions}</td>
            </tr>
        `;
    }).join('');
}

// ======================================
// EDIT MODAL
// ======================================

const editModal = document.getElementById('editRecordModal');
const editForm = document.getElementById('editProfitForm');

function openEditModal(record) {
    if (!record || !canManageRecord(record)) {
        showError('You are not allowed to edit this record.');
        return;
    }

    document.getElementById('editRecordId').value = record.id;

    document.getElementById('editProfitDate').value =
        record.profit_date;

    document.getElementById('editProfitAmount').value =
        record.profit_amount;

    document.getElementById('editDescription').value =
        record.description || '';

    document.getElementById('editMessage').textContent = '';

    document.getElementById('saveEditButton').disabled = false;

    editModal.style.display = 'flex';

    document.getElementById('editProfitAmount').focus();
}

function closeEditModal() {
    if (editModal) {
        editModal.style.display = 'none';
    }

    if (editForm) {
        editForm.reset();
    }

    const editMessage = document.getElementById('editMessage');

    if (editMessage) {
        editMessage.textContent = '';
    }
}

// ======================================
// SAVE EDITED PROFIT RECORD
// ======================================

async function saveEditedRecord(event) {
    event.preventDefault();

    const recordId = document.getElementById('editRecordId').value;

    const record = allRecords.find(
        item => String(item.id) === String(recordId)
    );

    if (!record || !canManageRecord(record)) {
        document.getElementById('editMessage').textContent =
            'You are not allowed to edit this record.';
        return;
    }

    const profitDate = document.getElementById('editProfitDate').value;

    const profitAmount = Number(
        document.getElementById('editProfitAmount').value
    );

    const description = document
        .getElementById('editDescription')
        .value.trim();

    const editMessage = document.getElementById('editMessage');
    const saveButton = document.getElementById('saveEditButton');

    if (!profitDate) {
        editMessage.textContent = 'Please select a profit date.';
        return;
    }

    if (!Number.isFinite(profitAmount) || profitAmount <= 0) {
        editMessage.textContent =
            'Enter a valid profit amount greater than zero.';
        return;
    }

    saveButton.disabled = true;
    saveButton.textContent = 'Saving...';

    try {
        let query = supabase
            .from('profit_records')
            .update({
                profit_date: profitDate,
                profit_amount: profitAmount,
                description: description || null
            })
            .eq('id', recordId);

        // Additional ownership restriction for staff.
        if (currentUserRole !== 'admin') {
            query = query.eq('created_by', currentUserId);
        }

        const { data, error } = await query
            .select('id')
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                'Record was not updated. Check your permissions or whether the record still exists.'
            );
        }

        closeEditModal();

        await reloadHistory();

        showSuccess('Profit record updated successfully.');

    } catch (error) {
        console.error('Update error:', error);

        editMessage.textContent =
            'Unable to update record: ' + error.message;

    } finally {
        saveButton.disabled = false;
        saveButton.textContent = 'Save Changes';
    }
}

// ======================================
// DELETE PROFIT RECORD
// ======================================

async function deleteRecord(recordId) {
    const record = allRecords.find(
        item => String(item.id) === String(recordId)
    );

    if (!record || !canManageRecord(record)) {
        showError('You are not allowed to delete this record.');
        return;
    }

    const confirmed = window.confirm(
        `Are you sure you want to permanently delete this profit record?\n\n` +
        `Staff: ${getStaffName(record)}\n` +
        `Amount: ${money(record.profit_amount)}\n` +
        `Date: ${formatDate(record.profit_date)}\n\n` +
        `This action cannot be undone.`
    );

    if (!confirmed) return;

    showError('Deleting profit record...');

    try {
        let query = supabase
            .from('profit_records')
            .delete()
            .eq('id', recordId);

        // Additional ownership restriction for staff.
        if (currentUserRole !== 'admin') {
            query = query.eq('created_by', currentUserId);
        }

        const { data, error } = await query
            .select('id')
            .maybeSingle();

        if (error) throw error;

        if (!data) {
            throw new Error(
                'Record was not deleted. Check your permissions or whether the record still exists.'
            );
        }

        await reloadHistory();

        showSuccess('Profit record deleted successfully.');

    } catch (error) {
        console.error('Delete error:', error);

        showError('Unable to delete record: ' + error.message);
    }
}

// ======================================
// RELOAD HISTORY AFTER CHANGES
// ======================================

async function reloadHistory() {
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

    if (currentUserRole !== 'admin') {
        query = query.eq('created_by', currentUserId);
    }

    const { data, error } = await query;

    if (error) {
        console.error(error);
        throw error;
    }

    allRecords = data || [];

    applyFilters();
}

// ======================================
// TABLE ACTION BUTTONS
// ======================================

document.getElementById('historyTable')
    .addEventListener('click', async event => {

        const button = event.target.closest('button[data-action]');

        if (!button) return;

        const action = button.dataset.action;
        const recordId = button.dataset.recordId;

        if (action === 'edit') {
            const record = allRecords.find(
                item => String(item.id) === String(recordId)
            );

            openEditModal(record);
        }

        if (action === 'delete') {
            button.disabled = true;

            try {
                await deleteRecord(recordId);
            } finally {
                button.disabled = false;
            }
        }
    });

// ======================================
// EDIT MODAL EVENT LISTENERS
// ======================================

if (editForm) {
    editForm.addEventListener('submit', saveEditedRecord);
}

document.getElementById('closeEditModal')
    ?.addEventListener('click', closeEditModal);

document.getElementById('cancelEdit')
    ?.addEventListener('click', closeEditModal);

if (editModal) {
    editModal.addEventListener('click', event => {
        if (event.target === editModal) {
            closeEditModal();
        }
    });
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
