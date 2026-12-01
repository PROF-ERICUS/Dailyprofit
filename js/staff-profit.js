
import { supabase } from './supabase.js';

// ======================================
// STAFF INFORMATION
// ======================================

const staffId = sessionStorage.getItem('staff_id');
const staffName = sessionStorage.getItem('staff_name');

const form = document.getElementById('profitForm');
const message = document.getElementById('message');
const submitButton = document.getElementById('submitProfit');

const money = amount =>
    'GH₵ ' + Number(amount || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

function localDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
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

function formatStaffDate(date) {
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
// CHECK STAFF SELECTION
// ======================================

if (!staffId || !staffName) {
    window.location.href = 'staff-access.html';
} else {

    document.getElementById('staffName').textContent = staffName;

    const today = localDate();

    document.getElementById('profitDate').value = today;
    document.getElementById('profitDate').max = today;

    // ======================================
    // CHANGE STAFF NAME
    // ======================================

    document.getElementById('changeStaff').addEventListener(
        'click',
        () => {
            sessionStorage.removeItem('staff_id');
            sessionStorage.removeItem('staff_name');

            window.location.href = 'staff-access.html';
        }
    );

    // ======================================
    // LOAD STAFF PROFIT HISTORY
    // ======================================

    async function loadMyProfitHistory() {
        const tbody = document.getElementById('myProfitHistory');

        tbody.innerHTML = `
            <tr>
                <td colspan="3">Loading records...</td>
            </tr>
        `;

        try {
            const { data, error } = await supabase.rpc(
                'get_staff_profit_history',
                {
                    p_staff_id: staffId
                }
            );

            if (error) throw error;

            const records = data || [];

            // Calculate total profit
            const total = records.reduce(
                (sum, record) =>
                    sum + Number(record.profit_amount),
                0
            );

            // Calculate today's profit
            const todayTotal = records
                .filter(record => record.profit_date === today)
                .reduce(
                    (sum, record) =>
                        sum + Number(record.profit_amount),
                    0
                );

            document.getElementById('myTotalProfit').textContent =
                money(total);

            document.getElementById('myTodayProfit').textContent =
                money(todayTotal);

            if (!records.length) {
                tbody.innerHTML = `
                    <tr>
                        <td colspan="3">No profit records yet.</td>
                    </tr>
                `;
                return;
            }

            tbody.innerHTML = records.map(record => `
                <tr>
                    <td>${formatStaffDate(record.profit_date)}</td>

                    <td>
                        ${escapeHTML(record.description || '-')}
                    </td>

                    <td>
                        <strong>${money(record.profit_amount)}</strong>
                    </td>
                </tr>
            `).join('');

        } catch (error) {
            console.error('Staff history error:', error);

            tbody.innerHTML = `
                <tr>
                    <td colspan="3">Unable to load profit history.</td>
                </tr>
            `;

            message.style.color = 'red';
            message.textContent =
                'Unable to load history: ' + error.message;
        }
    }

    // ======================================
    // SUBMIT PROFIT
    // ======================================

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        const amount = Number(
            document.getElementById('profitAmount').value
        );

        const date =
            document.getElementById('profitDate').value;

        const description =
            document.getElementById('description').value.trim();

        if (!staffId || !amount || amount <= 0 || !date) {
            message.style.color = 'red';
            message.textContent =
                'Please enter valid profit details.';
            return;
        }

        if (date > today) {
            message.style.color = 'red';
            message.textContent =
                'Future profit dates are not allowed.';
            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';
        message.textContent = '';

        try {
            const { data, error } = await supabase.rpc(
                'submit_staff_profit',
                {
                    p_staff_id: staffId,
                    p_amount: amount,
                    p_date: date,
                    p_description: description || null
                }
            );

            if (error) throw error;

            message.style.color = 'green';
            message.textContent =
                'Profit submitted successfully!';

            form.reset();

            document.getElementById('profitDate').value = today;

            // Refresh history and totals immediately
            await loadMyProfitHistory();

        } catch (error) {
            console.error('Profit submission error:', error);

            message.style.color = 'red';
            message.textContent =
                error.message || 'Unable to submit profit.';

        } finally {
            submitButton.disabled = false;
            submitButton.textContent = 'Submit Profit';
        }
    });

    // ======================================
    // INITIAL PAGE LOAD
    // ======================================

    loadMyProfitHistory();
}
