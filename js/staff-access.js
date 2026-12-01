
import { supabase } from './supabase.js';

const staffSelect = document.getElementById('staffSelect');
const form = document.getElementById('staffAccessForm');
const message = document.getElementById('message');
const continueBtn = document.getElementById('continueBtn');

async function loadStaff() {
    try {
        const { data, error } = await supabase.rpc('get_staff_list');

        if (error) throw error;

        staffSelect.innerHTML =
            '<option value="">Select your name</option>';

        data.forEach(staff => {
            const option = document.createElement('option');
            option.value = staff.id;
            option.textContent = staff.full_name;
            staffSelect.appendChild(option);
        });

        if (!data.length) {
            staffSelect.innerHTML =
                '<option value="">No active staff available</option>';
        }

    } catch (error) {
        console.error(error);
        message.textContent = 'Unable to load staff. Please try again.';
    }
}

form.addEventListener('submit', (event) => {
    event.preventDefault();

    const staffId = staffSelect.value;
    const staffName =
        staffSelect.options[staffSelect.selectedIndex].text;

    if (!staffId) {
        message.textContent = 'Please select your name.';
        return;
    }

    sessionStorage.setItem('staff_id', staffId);
    sessionStorage.setItem('staff_name', staffName);

    window.location.href = 'staff-profit.html';
});

loadStaff();
