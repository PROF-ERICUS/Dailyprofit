
import { supabase } from './supabase.js';

let staffRecords = [];
let currentUser = null;

// ======================================
// ELEMENTS
// ======================================

const staffTable = document.getElementById('staffTable');
const staffMessage = document.getElementById('staffMessage');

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

function escapeHTML(value) {
    return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[char]);
}

function showMessage(message, type = 'success') {
    staffMessage.textContent = message;
    staffMessage.className = `staff-message ${type}`;
}

// ======================================
// ADMIN AUTHENTICATION
// ======================================

async function initializeStaff() {

    const { data: authData, error: authError } =
        await supabase.auth.getUser();

    if (authError || !authData.user) {
        window.location.href = 'index.html';
        return;
    }

    currentUser = authData.user;

    const { data: profile, error } = await supabase
        .from('profiles')
        .select('full_name, role, is_active')
        .eq('id', currentUser.id)
        .single();

    if (error || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
        return;
    }

    if (profile.role !== 'admin') {
        alert('Access denied. Administrator access is required.');
        window.location.href = 'dashboard.html';
        return;
    }

    document.getElementById('userName').textContent =
        profile.full_name;

    document.getElementById('userRole').textContent =
        profile.role;

    await loadStaff();
}

// ======================================
// LOAD STAFF ACCOUNTS
// ======================================

async function loadStaff() {

    staffTable.innerHTML = `
        <tr>
            <td colspan="5">Loading staff accounts...</td>
        </tr>
    `;

    const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, email, role, is_active, created_at')
        .order('created_at', { ascending: false });

    if (error) {

        console.error('Staff loading error:', error);

        showMessage(error.message, 'error');

        staffTable.innerHTML = `
            <tr>
                <td colspan="5">Unable to load staff accounts.</td>
            </tr>
        `;

        return;
    }

    staffRecords = data || [];

    updateStatistics();
    renderStaff();
}

// ======================================
// UPDATE STAFF STATISTICS
// ======================================

function updateStatistics() {

    document.getElementById('totalStaff').textContent =
        staffRecords.length;

    document.getElementById('activeStaff').textContent =
        staffRecords.filter(s => s.is_active).length;

    document.getElementById('inactiveStaff').textContent =
        staffRecords.filter(s => !s.is_active).length;

    document.getElementById('adminCount').textContent =
        staffRecords.filter(s => s.role === 'admin').length;
}

// ======================================
// DISPLAY STAFF ACCOUNTS
// ======================================

function renderStaff() {

    const search = document
        .getElementById('staffSearch')
        .value.trim().toLowerCase();

    const filtered = staffRecords.filter(staff =>
        (staff.full_name || '').toLowerCase().includes(search) ||
        (staff.email || '').toLowerCase().includes(search)
    );

    if (!filtered.length) {

        staffTable.innerHTML = `
            <tr>
                <td colspan="5">No matching accounts found.</td>
            </tr>
        `;

        return;
    }

    staffTable.innerHTML = filtered.map(staff => {

        const isSelf = staff.id === currentUser.id;

        const joined = staff.created_at
            ? new Date(staff.created_at).toLocaleDateString('en-GH')
            : '-';

        return `
            <tr>

                <td>
                    <strong>${escapeHTML(staff.full_name)}</strong>
                    <br>
                    <small>
                        ${escapeHTML(staff.email || 'No email')}
                    </small>
                </td>

                <td>
                    <select
                        class="role-select"
                        data-role="${staff.id}"
                        ${isSelf ? 'disabled' : ''}
                    >

                        <option value="staff"
                            ${staff.role === 'staff' ? 'selected' : ''}>
                            Staff
                        </option>

                        <option value="admin"
                            ${staff.role === 'admin' ? 'selected' : ''}>
                            Admin
                        </option>

                    </select>
                </td>

                <td>
                    <span class="status-label ${
                        staff.is_active ? 'active' : 'inactive'
                    }">
                        ${staff.is_active ? 'Active' : 'Inactive'}
                    </span>
                </td>

                <td>${joined}</td>

                <td>

                    ${
                        isSelf
                        ? '<span>Current account</span>'
                        : `
                            <button
                                class="staff-action ${
                                    staff.is_active ? 'deactivate' : 'activate'
                                }"
                                data-toggle="${staff.id}"
                            >
                                ${staff.is_active ? 'Deactivate' : 'Activate'}
                            </button>
                        `
                    }

                </td>

            </tr>
        `;

    }).join('');
}

// ======================================
// UPDATE STAFF ROLE
// ======================================

async function updateRole(userId, newRole) {

    if (userId === currentUser.id) {

        showMessage(
            'You cannot change your own administrator role.',
            'error'
        );

        return loadStaff();
    }

    if (!['admin', 'staff'].includes(newRole)) {
        showMessage('Invalid account role.', 'error');
        return loadStaff();
    }

    if (!confirm(`Change this account's role to ${newRole}?`)) {
        return loadStaff();
    }

    const { error } = await supabase
        .from('profiles')
        .update({ role: newRole })
        .eq('id', userId);

    if (error) {

        showMessage(error.message, 'error');

        return;
    }

    showMessage('User role updated successfully.');

    await loadStaff();
}

// ======================================
// ACTIVATE / DEACTIVATE ACCOUNT
// ======================================

async function toggleAccount(userId) {

    const staff = staffRecords.find(s => s.id === userId);

    if (!staff) return;

    if (userId === currentUser.id) {

        showMessage(
            'You cannot deactivate your own account.',
            'error'
        );

        return;
    }

    const newStatus = !staff.is_active;

    const action = newStatus ? 'activate' : 'deactivate';

    if (!confirm(
        `Are you sure you want to ${action} ${staff.full_name}?`
    )) {
        return;
    }

    const { error } = await supabase
        .from('profiles')
        .update({ is_active: newStatus })
        .eq('id', userId);

    if (error) {

        showMessage(error.message, 'error');

        return;
    }

    showMessage(`Account successfully ${action}d.`);

    await loadStaff();
}

// ======================================
// ROLE CHANGE EVENT
// ======================================

staffTable.addEventListener('change', async event => {

    const select = event.target.closest('[data-role]');

    if (select) {
        await updateRole(
            select.dataset.role,
            select.value
        );
    }

});

// ======================================
// ACCOUNT STATUS EVENT
// ======================================

staffTable.addEventListener('click', async event => {

    const button = event.target.closest('[data-toggle]');

    if (button) {

        button.disabled = true;

        await toggleAccount(button.dataset.toggle);
    }

});

// ======================================
// SEARCH STAFF
// ======================================

document.getElementById('staffSearch')
    .addEventListener('input', renderStaff);

// ======================================
// REFRESH STAFF
// ======================================

document.getElementById('refreshStaff')
    .addEventListener('click', async () => {

        const button = document.getElementById('refreshStaff');

        button.disabled = true;
        button.textContent = 'Refreshing...';

        try {
            await loadStaff();
        } finally {
            button.disabled = false;
            button.textContent = '↻ Refresh';
        }

    });

// ======================================
// LOGOUT
// ======================================

document.getElementById('logoutButton')
    .addEventListener('click', async () => {

        await supabase.auth.signOut();

        window.location.href = 'index.html';

    });

// ======================================
// START APPLICATION
// ======================================

initializeStaff();
