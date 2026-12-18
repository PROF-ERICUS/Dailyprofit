
import { supabase } from './supabase.js';

// ======================================
// LOGIN ELEMENTS
// ======================================

const loginForm = document.getElementById('loginForm');
const loginMessage = document.getElementById('loginMessage');
const loginButton = document.getElementById('loginButton');

// ======================================
// DISPLAY LOGIN MESSAGE
// ======================================

function showLoginMessage(text, type = 'error') {
    loginMessage.textContent = text;
    loginMessage.className = `login-message ${type}`;
}

// ======================================
// ADMIN LOGIN
// ======================================

loginForm.addEventListener('submit', async (e) => {

    e.preventDefault();

    loginButton.disabled = true;
    loginButton.textContent = 'Signing in...';

    showLoginMessage('');

    const email = document.getElementById('email').value.trim();
    const password = document.getElementById('password').value;

    if (!email || !password) {
        showLoginMessage('Please enter your email and password.');

        loginButton.disabled = false;
        loginButton.textContent = 'Sign In';

        return;
    }

    try {

        // ======================================
        // SUPABASE AUTHENTICATION
        // ======================================

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;

        if (!data.user) {
            throw new Error('Unable to authenticate your account.');
        }

        // ======================================
        // FETCH USER PROFILE
        // ======================================

        const { data: profile, error: profileError } = await supabase
            .from('profiles')
            .select('full_name, role, is_active')
            .eq('id', data.user.id)
            .single();

        if (profileError) throw profileError;

        if (!profile) {
            throw new Error('User profile was not found.');
        }

        // ======================================
        // CHECK ACCOUNT STATUS
        // ======================================

        if (!profile.is_active) {

            await supabase.auth.signOut();

            throw new Error(
                'Your account has been deactivated. Contact your administrator.'
            );
        }

        // ======================================
        // CHECK ADMIN ROLE
        // ======================================

        if (profile.role !== 'admin') {

            await supabase.auth.signOut();

            throw new Error(
                'Access denied. Please use the Staff Access page.'
            );
        }

        // ======================================
        // SAVE SESSION INFORMATION
        // ======================================

        sessionStorage.setItem('userRole', profile.role);
        sessionStorage.setItem('userName', profile.full_name);

        // ======================================
        // REDIRECT TO DASHBOARD
        // ======================================

        window.location.href = 'dashboard.html';

    } catch (error) {

        console.error('Login error:', error);

        showLoginMessage(
            error.message || 'Unable to sign in. Please try again.'
        );

    } finally {

        loginButton.disabled = false;
        loginButton.textContent = 'Sign In';

    }

});
