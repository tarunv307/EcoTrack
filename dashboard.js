// Initialize Charts
const ctx = document.getElementById('weeklyChart').getContext('2d');
new Chart(ctx, {
    type: 'pie',
    data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [{
            label: 'CO2 Emission',
            data: [12, 19, 3, 5, 2, 3, 7],
            backgroundColor: [
                '#22C55E', '#3B82F6', '#F97316', '#A855F7', '#EC4899', '#06B6D4', '#EAB308'
            ],
            borderWidth: 0
        }]
    },
    options: { responsive: true, maintainAspectRatio: false }
});

// Dark Mode Toggle Logic
document.getElementById('themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('dark-mode');
});