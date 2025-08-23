class RevenueOpsApp {
    constructor() {
        this.baseURL = window.location.origin; // Use same origin as the page
        this.currentPage = 'dashboard';
        this.currentPeriod = '30d';
        
        this.init();
    }

    init() {
        this.setupEventListeners();
        this.loadPage('dashboard');
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const page = e.target.closest('.nav-item').dataset.page;
                this.navigateTo(page);
            });
        });

        // Period selector
        document.querySelectorAll('.period-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.currentPeriod = e.target.dataset.period;
                if (this.currentPage === 'dashboard') {
                    this.loadDashboard();
                }
            });
        });
    }

    navigateTo(page) {
        // Update navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.classList.remove('active');
        });
        document.querySelector(`[data-page="${page}"]`).classList.add('active');

        // Show/hide pages
        document.querySelectorAll('.page').forEach(pageEl => {
            pageEl.classList.add('hidden');
        });
        document.getElementById(`${page}-page`).classList.remove('hidden');

        this.currentPage = page;
        this.loadPage(page);
    }

    loadPage(page) {
        switch (page) {
            case 'dashboard':
                this.loadDashboard();
                break;
            case 'companies':
                this.loadCompanies();
                break;
            case 'contacts':
                this.loadContacts();
                break;
            case 'opportunities':
                this.loadOpportunities();
                break;
            case 'campaigns':
                this.loadCampaigns();
                break;
            case 'attribution':
                this.loadAttribution();
                break;
            case 'financial':
                this.loadFinancial();
                break;
        }
    }

    async loadDashboard() {
        try {
            this.showLoading('dashboard');
            const response = await fetch(`${this.baseURL}/api/v1/dashboard/overview?period=${this.currentPeriod}`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch dashboard data');
            }
            
            const data = await response.json();
            
            if (data.success) {
                this.renderDashboard(data.data);
                this.hideLoading('dashboard');
            } else {
                throw new Error(data.message || 'Failed to load dashboard');
            }
        } catch (error) {
            console.error('Dashboard error:', error);
            this.showError('dashboard', error.message);
            this.hideLoading('dashboard');
        }
    }

    async loadCompanies() {
        try {
            this.showLoading('companies');
            const response = await fetch(`${this.baseURL}/api/v1/companies`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch companies');
            }
            
            const data = await response.json();
            this.renderCompanies(data.data || []);
            this.hideLoading('companies');
        } catch (error) {
            console.error('Companies error:', error);
            this.showError('companies', error.message);
            this.hideLoading('companies');
        }
    }

    async loadContacts() {
        try {
            this.showLoading('contacts');
            const response = await fetch(`${this.baseURL}/api/v1/contacts`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch contacts');
            }
            
            const data = await response.json();
            this.renderContacts(data.data || []);
            this.hideLoading('contacts');
        } catch (error) {
            console.error('Contacts error:', error);
            this.showError('contacts', error.message);
            this.hideLoading('contacts');
        }
    }

    async loadOpportunities() {
        try {
            this.showLoading('opportunities');
            const response = await fetch(`${this.baseURL}/api/v1/opportunities`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch opportunities');
            }
            
            const data = await response.json();
            this.renderOpportunities(data.data || []);
            this.hideLoading('opportunities');
        } catch (error) {
            console.error('Opportunities error:', error);
            this.showError('opportunities', error.message);
            this.hideLoading('opportunities');
        }
    }

    async loadCampaigns() {
        try {
            this.showLoading('campaigns');
            const response = await fetch(`${this.baseURL}/api/v1/campaigns`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch campaigns');
            }
            
            const data = await response.json();
            this.renderCampaigns(data.data || []);
            this.hideLoading('campaigns');
        } catch (error) {
            console.error('Campaigns error:', error);
            this.showError('campaigns', error.message);
            this.hideLoading('campaigns');
        }
    }

    async loadAttribution() {
        try {
            this.showLoading('attribution');
            const response = await fetch(`${this.baseURL}/api/v1/dashboard/revenue-attribution?period=${this.currentPeriod}`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch attribution data');
            }
            
            const data = await response.json();
            this.renderAttribution(data.data);
            this.hideLoading('attribution');
        } catch (error) {
            console.error('Attribution error:', error);
            this.showError('attribution', error.message);
            this.hideLoading('attribution');
        }
    }

    async loadFinancial() {
        try {
            this.showLoading('financial');
            const response = await fetch(`${this.baseURL}/api/v1/financial`);
            
            if (!response.ok) {
                throw new Error('Failed to fetch financial data');
            }
            
            const data = await response.json();
            this.renderFinancial(data.data || []);
            this.hideLoading('financial');
        } catch (error) {
            console.error('Financial error:', error);
            this.showError('financial', error.message);
            this.hideLoading('financial');
        }
    }

    renderDashboard(data) {
        // Update metrics
        document.getElementById('pipeline-value').textContent = this.formatCurrency(data.pipeline?.total_value || 0);
        document.getElementById('revenue-total').textContent = this.formatCurrency(data.revenue?.total || 0);
        document.getElementById('marketing-spend').textContent = this.formatCurrency(data.marketing?.total_spend || 0);
        document.getElementById('conversion-rate').textContent = (data.marketing?.conversion_rate || 0).toFixed(1) + '%';

        // Update channels table
        const channelsTable = document.getElementById('channels-table');
        channelsTable.innerHTML = '';

        if (data.top_channels && data.top_channels.length > 0) {
            data.top_channels.forEach(channel => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${channel.channel || 'Unknown'}</td>
                    <td>${this.formatCurrency(channel.revenue || 0)}</td>
                    <td>${channel.conversions || 0}</td>
                `;
                channelsTable.appendChild(row);
            });
        } else {
            channelsTable.innerHTML = '<tr><td colspan="3">No channel data available</td></tr>';
        }
    }

    renderCompanies(companies) {
        const table = document.getElementById('companies-table');
        table.innerHTML = '';

        if (companies.length > 0) {
            companies.forEach(company => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${company.name || 'N/A'}</td>
                    <td>${company.industry || 'N/A'}</td>
                    <td>${company.employee_count || 'N/A'}</td>
                    <td>${this.formatDate(company.created_at)}</td>
                `;
                table.appendChild(row);
            });
        } else {
            table.innerHTML = '<tr><td colspan="4">No companies found</td></tr>';
        }
    }

    renderContacts(contacts) {
        const table = document.getElementById('contacts-table');
        table.innerHTML = '';

        if (contacts.length > 0) {
            contacts.forEach(contact => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${contact.first_name || ''} ${contact.last_name || ''}</td>
                    <td>${contact.email || 'N/A'}</td>
                    <td>${contact.company?.name || 'N/A'}</td>
                    <td>${contact.job_title || 'N/A'}</td>
                `;
                table.appendChild(row);
            });
        } else {
            table.innerHTML = '<tr><td colspan="4">No contacts found</td></tr>';
        }
    }

    renderOpportunities(opportunities) {
        const table = document.getElementById('opportunities-table');
        table.innerHTML = '';

        if (opportunities.length > 0) {
            opportunities.forEach(opp => {
                const row = document.createElement('tr');
                row.innerHTML = `
                    <td>${opp.name || 'N/A'}</td>
                    <td>${opp.company?.name || 'N/A'}</td>
                    <td>${this.formatCurrency(opp.amount || 0)}</td>
                    <td><span class="status-badge">${opp.stage || 'N/A'}</span></td>
                    <td>${this.formatDate(opp.expected_close_date)}</td>
                `;
                table.appendChild(row);
            });
        } else {
            table.innerHTML = '<tr><td colspan="5">No opportunities found</td></tr>';
        }
    }

    renderCampaigns(campaigns) {
        const table = document.getElementById('campaigns-table');
        table.innerHTML = '';

        if (campaigns.length > 0) {
            campaigns.forEach(campaign => {
                const row = document.createElement('tr');
                const statusClass = campaign.status === 'active' ? 'status-active' : 'status-paused';
                row.innerHTML = `
                    <td>${campaign.name || 'N/A'}</td>
                    <td>${campaign.platform || 'N/A'}</td>
                    <td><span class="status-badge ${statusClass}">${campaign.status || 'N/A'}</span></td>
                    <td>${this.formatCurrency(campaign.spend_total || 0)}</td>
                    <td>${this.formatNumber(campaign.impressions || 0)}</td>
                `;
                table.appendChild(row);
            });
        } else {
            table.innerHTML = '<tr><td colspan="5">No campaigns found</td></tr>';
        }
    }

    renderAttribution(data) {
        const content = document.getElementById('attribution-content');
        if (data && data.channels && data.channels.length > 0) {
            content.innerHTML = `
                <h4>Channel Attribution (${data.model || 'linear'} model)</h4>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Channel</th>
                            <th>Revenue</th>
                            <th>Conversions</th>
                            <th>Cost</th>
                            <th>ROI</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.channels.map(channel => `
                            <tr>
                                <td>${channel.channel || 'N/A'}</td>
                                <td>${this.formatCurrency(channel.revenue || 0)}</td>
                                <td>${channel.conversions || 0}</td>
                                <td>${this.formatCurrency(channel.cost || 0)}</td>
                                <td>${channel.roi ? (channel.roi * 100).toFixed(1) + '%' : 'N/A'}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `;
        } else {
            content.innerHTML = '<p>No attribution data available for the selected period.</p>';
        }
    }

    renderFinancial(transactions) {
        const table = document.getElementById('financial-table');
        table.innerHTML = '';

        if (transactions.length > 0) {
            transactions.forEach(txn => {
                const row = document.createElement('tr');
                const statusClass = txn.status === 'paid' ? 'status-active' : 'status-paused';
                row.innerHTML = `
                    <td>${this.formatDate(txn.transaction_date)}</td>
                    <td>${txn.type || 'N/A'}</td>
                    <td>${this.formatCurrency(txn.net_amount || 0)}</td>
                    <td><span class="status-badge ${statusClass}">${txn.status || 'N/A'}</span></td>
                    <td>${txn.description || 'N/A'}</td>
                `;
                table.appendChild(row);
            });
        } else {
            table.innerHTML = '<tr><td colspan="5">No financial transactions found</td></tr>';
        }
    }

    showLoading(page) {
        document.getElementById(`${page}-loading`).classList.remove('hidden');
        document.getElementById(`${page}-content`).classList.add('hidden');
        document.getElementById(`${page}-error`).classList.add('hidden');
    }

    hideLoading(page) {
        document.getElementById(`${page}-loading`).classList.add('hidden');
        document.getElementById(`${page}-content`).classList.remove('hidden');
    }

    showError(page, message) {
        document.getElementById(`${page}-error`).classList.remove('hidden');
        document.getElementById(`${page}-error`).textContent = message;
        document.getElementById(`${page}-content`).classList.add('hidden');
    }

    formatCurrency(amount) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(amount);
    }

    formatNumber(num) {
        return new Intl.NumberFormat('en-US').format(num);
    }

    formatDate(dateString) {
        if (!dateString) return 'N/A';
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }
}

// Initialize app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new RevenueOpsApp();
});