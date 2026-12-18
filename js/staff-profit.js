
import { supabase } from './supabase.js';

// ======================================
// STAFF INFORMATION
// ======================================

const staffId = sessionStorage.getItem('staff_id');
const staffName = sessionStorage.getItem('staff_name');

const form = document.getElementById('profitForm');
const message = document.getElementById('message');
const submitButton = document.getElementById('submitProfit');

const amountInput = document.getElementById('profitAmount');
const dateInput = document.getElementById('profitDate');
const descriptionInput = document.getElementById('description');

const money = amount =>
    'GH₵ ' + Number(amount || 0).toLocaleString('en-GH', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });

// ======================================
// DATE FUNCTIONS
// ======================================

function localDate(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
}

function formatStaffDate(date) {
    if (!date) return '-';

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
// SECURITY: ESCAPE HTML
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

// ======================================
// DISPLAY MESSAGE
// ======================================

function showMessage(text, type = 'error') {
    message.textContent = text;

    message.style.color =
        type === 'success' ? '#167d64' : '#dc2626';
}

// ======================================
// CHECK STAFF SELECTION
// ======================================

if (!staffId || !staffName) {

    window.location.href = 'staff-access.html';

} else {

    document.getElementById('staffName').textContent = staffName;

    const today = localDate();

    dateInput.value = today;
    dateInput.max = today;

    // ======================================
    // CHANGE STAFF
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

            // Update summary cards
            document.getElementById('myTotalProfit').textContent =
                money(total);

            document.getElementById('myTodayProfit').textContent =
                money(todayTotal);

            // No records
            if (!records.length) {

                tbody.innerHTML = `
                    <tr>
                        <td colspan="3">No profit records yet.</td>
                    </tr>
                `;

                return;
            }

            // Display records
            tbody.innerHTML = records.map(record => `
                <tr>
                    <td>
                        ${formatStaffDate(record.profit_date)}
                    </td>

                    <td>
                        ${escapeHTML(record.description || '-')}
                    </td>

                    <td>
                        <strong>
                            ${money(record.profit_amount)}
                        </strong>
                    </td>
                </tr>
            `).join('');

        } catch (error) {

            console.error('Staff history error:', error);

            tbody.innerHTML = `
                <tr>
                    <td colspan="3">
                        Unable to load profit history.
                    </td>
                </tr>
            `;

            showMessage(
                'Unable to load history: ' + error.message,
                'error'
            );
        }
    }

    // ======================================
    // SUBMIT PROFIT
    // ======================================

    form.addEventListener('submit', async (event) => {

        event.preventDefault();

        const amount = Number(amountInput.value);
        const date = dateInput.value;
        const description = descriptionInput.value.trim();

        // Validate amount
        if (!Number.isFinite(amount) || amount <= 0 || !date) {

            showMessage(
                'Please enter valid profit details.',
                'error'
            );

            return;
        }

        // Prevent future dates
        if (date > today) {

            showMessage(
                'Future profit dates are not allowed.',
                'error'
            );

            return;
        }

        submitButton.disabled = true;
        submitButton.textContent = 'Submitting...';

        message.textContent = '';

        try {

            // Submit through Supabase RPC
            const { error } = await supabase.rpc(
                'submit_staff_profit',
                {
                    p_staff_id: staffId,
                    p_amount: amount,
                    p_date: date,
                    p_description: description || null
                }
            );

            if (error) throw error;

            // Success
            showMessage(
                'Profit submitted successfully! ' + money(amount),
                'success'
            );

            // Reset form
            form.reset();

            dateInput.value = today;

            // Refresh history and totals immediately
            await loadMyProfitHistory();

        } catch (error) {

            console.error('Profit submission error:', error);

            showMessage(
                error.message || 'Unable to submit profit.',
                'error'
            );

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
