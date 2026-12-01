
import { supabase } from './supabase.js';

const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const loginButton = document.getElementById('loginButton');

loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';
    loginMessage.textContent = '';

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    try {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('full_name, role, is_active')
            .eq('id', data.user.id)
            .single();

        if (profileError) throw profileError;

        if (!profile.is_active) {
            await supabase.auth.signOut();
            throw new Error('Your account has been deactivated.');
        }

        sessionStorage.setItem('userRole', profile.role);
        sessionStorage.setItem('userName', profile.full_name);

        window.location.href = 'dashboard.html';

    } catch (error) {
        loginMessage.textContent = error.message;
    } finally {
        loginButton.disabled = false;
        loginButton.textContent = 'Sign In';
    }
});
