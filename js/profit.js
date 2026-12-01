
import { supabase } from './supabase.js';

const form = document.getElementById('recordProfitForm');
const amountInput = document.getElementById('profitAmount');
const dateInput = document.getElementById('profitDate');
const descriptionInput = document.getElementById('description');
const message = document.getElementById('formMessage');
const submitButton = document.getElementById('submitProfit');

function getLocalDate() {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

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
        document.getElementById('staffLink').style.display = 'none';
        document.getElementById('reportsLink').style.display = 'none';
    }

    dateInput.value = getLocalDate();
}

function showMessage(text, type) {
    message.textContent = text;
    message.className = `form-message ${type}`;
}

form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const amount = Number(amountInput.value);
    const profitDate = dateInput.value;
    const description = descriptionInput.value.trim();

    if (!Number.isFinite(amount) || amount <= 0) {
        showMessage('Enter a valid profit amount greater than zero.', 'error');
        return;
    }

    if (!profitDate) {
        showMessage('Please select the profit date.', 'error');
        return;
    }

    const today = getLocalDate();

    if (profitDate > today) {
        showMessage('Future dates cannot be recorded.', 'error');
        return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Saving Profit...';

    try {
        const { data: authData, error: authError } =
            await supabase.auth.getUser();

        if (authError || !authData.user) {
            throw new Error('Your session has expired. Please sign in again.');
        }

        const { error } = await supabase
            .from('profit_records')
            .insert([{
                profit_amount: amount,
                profit_date: profitDate,
                description: description || null,
                created_by: authData.user.id
            }]);

        if (error) throw error;

        showMessage(
            'Profit successfully recorded! GH₵ ' +
            amount.toFixed(2),
            'success'
        );

        form.reset();
        dateInput.value = getLocalDate();

    } catch (error) {
        showMessage(error.message, 'error');
    } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'Save Profit Record';
    }
});

document.getElementById('logoutButton').addEventListener(
    'click',
    async () => {
        await supabase.auth.signOut();
        window.location.href = 'index.html';
    }
);

initializePage();
