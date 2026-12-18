
import { supabase } from './supabase.js';

const form = document.getElementById('recordProfitForm');
const amountInput = document.getElementById('profitAmount');
const dateInput = document.getElementById('profitDate');
const descriptionInput = document.getElementById('description');
const message = document.getElementById('formMessage');
const submitButton = document.getElementById('submitProfit');

// ======================================
// LOCAL DATE
// ======================================

function getLocalDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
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
// INITIALIZE PAGE
// ======================================

async function initializePage() {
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

    dateInput.value = getLocalDate();
}

// ======================================
// DISPLAY FORM MESSAGE
// ======================================

function showMessage(text, type) {
    message.textContent = text;
    message.className = `form-message ${type}`;
}

// ======================================
// SAVE PROFIT RECORD
// ======================================

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const amount = Number(amountInput.value);
    const profitDate = dateInput.value;
    const description = descriptionInput.value.trim();

    // Validate amount
    if (!Number.isFinite(amount) || amount <= 0) {
        showMessage(
            'Enter a valid profit amount greater than zero.',
            'error'
        );
        return;
    }

    // Validate date
    if (!profitDate) {
        showMessage(
            'Please select the profit date.',
            'error'
        );
        return;
    }

    // Prevent future dates
    const today = getLocalDate();

    if (profitDate > today) {
        showMessage(
            'Future dates cannot be recorded.',
            'error'
        );
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Saving Profit...';

    try {
        // Verify authenticated user
        const { data: authData, error: authError } =
            await supabase.auth.getUser();

        if (authError || !authData.user) {
            throw new Error(
                'Your session has expired. Please sign in again.'
            );
        }

        // Insert profit record
        const { error } = await supabase
            .from('profit_records')
            .insert([{
                profit_amount: amount,
                profit_date: profitDate,
                description: description || null,
                created_by: authData.user.id
            }]);

        if (error) throw error;

        // Success message
        showMessage(
            'Profit successfully recorded! GH₵ ' +
            amount.toFixed(2),
            'success'
        );

        // Reset form
        form.reset();
        dateInput.value = getLocalDate();

    } catch (error) {
        console.error('Profit recording error:', error);

        showMessage(error.message, 'error');

    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Save Profit Record';
    }
});

// ======================================
// LOGOUT
// ======================================

document.getElementById('logoutButton').addEventListener(
    'click',
    async () => {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
    }
);

// ======================================
// START APPLICATION
// ======================================

initializePage();
