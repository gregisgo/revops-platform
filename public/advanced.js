class AdvancedAnalyticsPlatform {
    constructor() {
        this.baseURL = window.location.origin;
        this.currentPage = 'executive-dashboard';
        this.sqlEditor = null;
        this.currentQuery = '';
        this.templates = [];
        this.selectedTemplate = null;
        this.charts = {};
        
        this.init();
    }

    init() {
        this.initializeCodeMirror();
        this.setupEventListeners();
        this.loadPage(this.currentPage);
        this.loadTemplates();
        this.loadSchema();
    }

    initializeCodeMirror() {
        const sqlTextarea = document.getElementById('sql-editor');
        if (sqlTextarea) {
            this.sqlEditor = CodeMirror.fromTextArea(sqlTextarea, {
                mode: 'text/x-sql',
                theme: 'default',
                lineNumbers: true,
                autoCloseBrackets: true,
                matchBrackets: true,
                indentWithTabs: false,
                indentUnit: 2,
                hintOptions: {
                    tables: {
                        campaigns: ['id', 'name', 'platform', 'spend_total', 'impressions', 'clicks'],
                        attributions: ['id', 'channel', 'revenue_attributed', 'attribution_weight'],
                        companies: ['id', 'name', 'industry', 'employee_count'],
                        contacts: ['id', 'first_name', 'last_name', 'email', 'company_id'],
                        opportunities: ['id', 'name', 'amount', 'stage', 'company_id'],
                        financial_transactions: ['id', 'transaction_date', 'net_amount', 'type', 'status']
                    }
                }
            });

            this.sqlEditor.setSize(null, '200px');
            this.sqlEditor.on('change', () => {
                this.currentQuery = this.sqlEditor.getValue();
            });
        }
    }

    setupEventListeners() {
        // Navigation
        document.querySelectorAll('.nav-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const page = e.target.closest('.nav-item').dataset.page;
                this.navigateTo(page);
            });
        });

        // SQL Query Builder
        document.getElementById('execute-query')?.addEventListener('click', () => this.executeQuery());
        document.getElementById('clear-query')?.addEventListener('click', () => this.clearQuery());
        document.getElementById('export-csv')?.addEventListener('click', () => this.exportQueryResults());

        // Results tabs
        document.querySelectorAll('.results-tab').forEach(tab => {
            tab.addEventListener('click', (e) => {
                const tabName = e.target.dataset.tab;
                this.switchResultsTab(tabName);
            });
        });

        // Templates
        document.getElementById('run-template')?.addEventListener('click', () => this.runSelectedTemplate());

        // Dashboard
        document.getElementById('refresh-dashboard')?.addEventListener('click', () => this.loadExecutiveDashboard());
        document.getElementById('generate-insights')?.addEventListener('click', () => this.generateInsights());

        // File Upload
        this.setupFileUpload();
    }

    setupFileUpload() {
        const uploadZone = document.getElementById('upload-zone');
        const fileInput = document.getElementById('file-input');

        if (!uploadZone || !fileInput) return;

        uploadZone.addEventListener('click', () => fileInput.click());

        uploadZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            uploadZone.classList.add('dragover');
        });

        uploadZone.addEventListener('dragleave', () => {
            uploadZone.classList.remove('dragover');
        });

        uploadZone.addEventListener('drop', (e) => {
            e.preventDefault();
            uploadZone.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                this.handleFileUpload(files[0]);
            }
        });

        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                this.handleFileUpload(e.target.files[0]);
            }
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
            case 'executive-dashboard':
                this.loadExecutiveDashboard();
                break;
            case 'sql-query':
                // SQL query page is static
                break;
            case 'templates':
                this.displayTemplates();
                break;
            case 'insights':
                this.loadInsights();
                break;
            case 'data-upload':
                // Data upload page is static
                break;
            case 'schema':
                this.displaySchema();
                break;
        }
    }

    async loadExecutiveDashboard() {
        try {
            this.showLoading('dashboard');
            
            // Load executive dashboard data
            const [dashboardResponse, insightsResponse] = await Promise.all([
                fetch(`${this.baseURL}/api/v1/analytics/dashboard/executive`),
                fetch(`${this.baseURL}/api/v1/analytics/insights/automated`)
            ]);

            const dashboardData = await dashboardResponse.json();
            const insightsData = await insightsResponse.json();

            if (dashboardData.success) {
                this.renderExecutiveDashboard(dashboardData.data);
            }

            if (insightsData.success) {
                this.renderAutomatedInsights(insightsData.data.insights);
            }

            this.hideLoading('dashboard');

        } catch (error) {
            console.error('Error loading executive dashboard:', error);
            this.hideLoading('dashboard');
            this.showError('Failed to load executive dashboard');
        }
    }

    renderExecutiveDashboard(data) {
        // Render channel revenue chart
        if (data.revenueByChannel && data.revenueByChannel.length > 0) {
            this.renderChannelChart(data.revenueByChannel);
        }

        // Render campaign performance table
        if (data.campaignPerformance && data.campaignPerformance.length > 0) {
            this.renderCampaignPerformanceTable(data.campaignPerformance);
        }
    }

    renderChannelChart(channelData) {
        const ctx = document.getElementById('channel-chart');
        if (!ctx) return;

        // Destroy existing chart
        if (this.charts.channelChart) {
            this.charts.channelChart.destroy();
        }

        const labels = channelData.map(item => item.channel || 'Unknown');
        const revenues = channelData.map(item => item.total_revenue || 0);
        const conversions = channelData.map(item => item.conversions || 0);

        this.charts.channelChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: labels,
                datasets: [{
                    label: 'Revenue',
                    data: revenues,
                    backgroundColor: 'rgba(37, 99, 235, 0.8)',
                    borderColor: 'rgba(37, 99, 235, 1)',
                    borderWidth: 1,
                    yAxisID: 'y'
                }, {
                    label: 'Conversions',
                    data: conversions,
                    backgroundColor: 'rgba(16, 185, 129, 0.8)',
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 1,
                    type: 'line',
                    yAxisID: 'y1'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    y: {
                        type: 'linear',
                        display: true,
                        position: 'left',
                        title: {
                            display: true,
                            text: 'Revenue ($)'
                        },
                        ticks: {
                            callback: function(value) {
                                return '$' + value.toLocaleString();
                            }
                        }
                    },
                    y1: {
                        type: 'linear',
                        display: true,
                        position: 'right',
                        title: {
                            display: true,
                            text: 'Conversions'
                        },
                        grid: {
                            drawOnChartArea: false,
                        },
                    }
                },
                plugins: {
                    legend: {
                        display: true,
                        position: 'top'
                    },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        callbacks: {
                            label: function(context) {
                                const label = context.dataset.label || '';
                                const value = context.dataset.label === 'Revenue' 
                                    ? '$' + context.parsed.y.toLocaleString()
                                    : context.parsed.y.toLocaleString();
                                return label + ': ' + value;
                            }
                        }
                    }
                }
            }
        });
    }

    renderCampaignPerformanceTable(campaignData) {
        const container = document.getElementById('campaign-performance-table');
        if (!container) return;

        const table = document.createElement('table');
        table.className = 'data-table';

        // Header
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        ['Campaign', 'Platform', 'Spend', 'ROAS', 'Conversions', 'Cost per Conv.'].forEach(header => {
            const th = document.createElement('th');
            th.textContent = header;
            headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Body
        const tbody = document.createElement('tbody');
        campaignData.slice(0, 10).forEach(campaign => { // Show top 10
            const row = document.createElement('tr');
            
            const cells = [
                campaign.campaign_name || 'N/A',
                campaign.platform || 'N/A',
                this.formatCurrency(campaign.spend_total || 0),
                (campaign.roas || 0).toFixed(2) + 'x',
                campaign.conversions || 0,
                this.formatCurrency(campaign.cost_per_conversion || 0)
            ];

            cells.forEach(cellData => {
                const td = document.createElement('td');
                td.textContent = cellData;
                row.appendChild(td);
            });

            tbody.appendChild(row);
        });
        table.appendChild(tbody);

        container.innerHTML = '';
        container.appendChild(table);
    }

    renderAutomatedInsights(insights) {
        const container = document.getElementById('insights-list');
        if (!container || !insights || insights.length === 0) {
            container.innerHTML = '<p>No insights available. Check back later for automated recommendations.</p>';
            return;
        }

        container.innerHTML = '';
        
        insights.forEach(insight => {
            const insightEl = document.createElement('div');
            insightEl.className = 'insight-item';
            insightEl.innerHTML = `
                <span class="insight-priority ${insight.priority}">${insight.priority}</span>
                <h4>${insight.title}</h4>
                <p>${insight.description}</p>
                ${insight.action ? `<p><strong>Recommended Action:</strong> ${insight.action}</p>` : ''}
            `;
            container.appendChild(insightEl);
        });
    }

    async executeQuery() {
        if (!this.currentQuery.trim()) {
            this.showError('Please enter a SQL query');
            return;
        }

        try {
            this.showQueryLoading();

            const response = await fetch(`${this.baseURL}/api/v1/analytics/sql/execute`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    query: this.currentQuery,
                    parameters: {}
                })
            });

            const result = await response.json();

            if (result.success) {
                this.displayQueryResults(result);
            } else {
                this.showError(result.error || 'Query execution failed');
            }

        } catch (error) {
            console.error('Query execution error:', error);
            this.showError('Failed to execute query');
        }
    }

    displayQueryResults(result) {
        const { data, metadata, insights } = result;
        
        // Show results container
        document.getElementById('query-results').classList.remove('hidden');
        
        // Update row count
        document.getElementById('results-count').textContent = `${data.length} rows`;
        
        // Display data table
        this.renderDataTable(data, 'results-table-container');
        
        // Display insights if available
        if (insights) {
            this.renderQueryInsights(insights);
        }
        
        // Display metadata
        this.renderQueryMetadata(metadata);
        
        // Store current result for export
        this.currentQueryResult = result;
    }

    renderDataTable(data, containerId) {
        const container = document.getElementById(containerId);
        if (!container || !data.length) {
            container.innerHTML = '<p>No data returned</p>';
            return;
        }

        const table = document.createElement('table');
        table.className = 'data-table';

        // Header
        const thead = document.createElement('thead');
        const headerRow = document.createElement('tr');
        Object.keys(data[0]).forEach(header => {
            const th = document.createElement('th');
            th.textContent = header;
            headerRow.appendChild(th);
        });
        thead.appendChild(headerRow);
        table.appendChild(thead);

        // Body (limit to 100 rows for performance)
        const tbody = document.createElement('tbody');
        data.slice(0, 100).forEach(row => {
            const tr = document.createElement('tr');
            Object.values(row).forEach(value => {
                const td = document.createElement('td');
                td.textContent = value === null || value === undefined ? '' : String(value);
                tr.appendChild(td);
            });
            tbody.appendChild(tr);
        });
        table.appendChild(tbody);

        container.innerHTML = '';
        container.appendChild(table);

        if (data.length > 100) {
            const notice = document.createElement('p');
            notice.textContent = `Showing first 100 rows of ${data.length} total rows.`;
            notice.style.fontStyle = 'italic';
            notice.style.marginTop = '1rem';
            container.appendChild(notice);
        }
    }

    renderQueryInsights(insights) {
        const container = document.getElementById('query-insights');
        if (!container) return;

        const insightsHtml = `
            <h4>Query Insights</h4>
            <div class="insight-summary">
                <p><strong>Execution Time:</strong> ${insights.summary.executionTime}ms</p>
                <p><strong>Rows Returned:</strong> ${insights.summary.totalRows}</p>
                <p><strong>Columns:</strong> ${insights.summary.columns}</p>
            </div>
            
            ${insights.patterns.length > 0 ? `
                <h5>Data Patterns</h5>
                <ul>
                    ${insights.patterns.map(pattern => `
                        <li><strong>${pattern.type}:</strong> ${pattern.description}</li>
                    `).join('')}
                </ul>
            ` : ''}
            
            ${insights.recommendations.length > 0 ? `
                <h5>Recommendations</h5>
                <ul>
                    ${insights.recommendations.map(rec => `
                        <li><strong>${rec.title}:</strong> ${rec.description}</li>
                    `).join('')}
                </ul>
            ` : ''}
        `;

        container.innerHTML = insightsHtml;
    }

    renderQueryMetadata(metadata) {
        const container = document.getElementById('query-metadata');
        if (!container) return;

        container.innerHTML = `
            <h4>Query Metadata</h4>
            <pre><code>${JSON.stringify(metadata, null, 2)}</code></pre>
        `;
    }

    async loadTemplates() {
        try {
            const response = await fetch(`${this.baseURL}/api/v1/analytics/sql/templates`);
            const result = await response.json();
            
            if (result.success) {
                this.templates = result.data;
            }
        } catch (error) {
            console.error('Failed to load templates:', error);
        }
    }

    displayTemplates() {
        const container = document.getElementById('templates-grid');
        if (!container) return;

        this.hideLoading('templates');

        if (this.templates.length === 0) {
            container.innerHTML = '<p>No templates available</p>';
            return;
        }

        container.innerHTML = '';
        
        this.templates.forEach(template => {
            const templateCard = document.createElement('div');
            templateCard.className = 'template-card';
            templateCard.dataset.templateKey = template.key;
            
            templateCard.innerHTML = `
                <div class="template-title">${template.name}</div>
                <div class="template-description">${template.description}</div>
                <span class="template-category">${template.category}</span>
            `;

            templateCard.addEventListener('click', () => this.selectTemplate(template));
            container.appendChild(templateCard);
        });
    }

    selectTemplate(template) {
        // Update selected state
        document.querySelectorAll('.template-card').forEach(card => {
            card.classList.remove('selected');
        });
        document.querySelector(`[data-template-key="${template.key}"]`).classList.add('selected');
        
        this.selectedTemplate = template;
        
        // Show template execution panel
        document.getElementById('template-execution').classList.remove('hidden');
        document.getElementById('selected-template-title').textContent = template.name;
        
        // Render parameters
        this.renderTemplateParameters(template.parameters);
    }

    renderTemplateParameters(parameters) {
        const container = document.getElementById('template-parameters');
        if (!container) return;

        container.innerHTML = '';

        parameters.forEach(param => {
            const paramDiv = document.createElement('div');
            paramDiv.className = 'form-group';
            
            const label = document.createElement('label');
            label.className = 'form-label';
            label.textContent = param.name.replace(/_/g, ' ').toUpperCase();
            paramDiv.appendChild(label);

            let input;
            if (param.type === 'select') {
                input = document.createElement('select');
                input.className = 'form-select';
                param.options.forEach(option => {
                    const optionEl = document.createElement('option');
                    optionEl.value = option;
                    optionEl.textContent = option;
                    if (option === param.default) {
                        optionEl.selected = true;
                    }
                    input.appendChild(optionEl);
                });
            } else {
                input = document.createElement('input');
                input.className = 'form-input';
                input.type = param.type === 'date' ? 'date' : param.type === 'number' ? 'number' : 'text';
                input.value = param.default || '';
            }
            
            input.id = `param-${param.name}`;
            paramDiv.appendChild(input);
            container.appendChild(paramDiv);
        });
    }

    async runSelectedTemplate() {
        if (!this.selectedTemplate) return;

        const parameters = {};
        this.selectedTemplate.parameters.forEach(param => {
            const input = document.getElementById(`param-${param.name}`);
            if (input) {
                parameters[param.name] = input.value;
            }
        });

        try {
            this.showQueryLoading();

            const response = await fetch(`${this.baseURL}/api/v1/analytics/sql/template`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    templateKey: this.selectedTemplate.key,
                    parameters
                })
            });

            const result = await response.json();

            if (result.success) {
                this.displayTemplateResults(result);
            } else {
                this.showError(result.error || 'Template execution failed');
            }

        } catch (error) {
            console.error('Template execution error:', error);
            this.showError('Failed to execute template');
        }
    }

    displayTemplateResults(result) {
        const container = document.getElementById('template-results');
        if (!container) return;

        container.innerHTML = `
            <div class="card-header">
                <h4>Results (${result.data.length} rows)</h4>
            </div>
            <div id="template-results-table"></div>
        `;

        this.renderDataTable(result.data, 'template-results-table');
    }

    async loadSchema() {
        try {
            const response = await fetch(`${this.baseURL}/api/v1/analytics/sql/schema`);
            const result = await response.json();
            
            if (result.success) {
                this.schema = result.data;
            }
        } catch (error) {
            console.error('Failed to load schema:', error);
        }
    }

    displaySchema() {
        const container = document.getElementById('schema-tables');
        if (!container) return;

        this.hideLoading('schema');

        if (!this.schema || Object.keys(this.schema).length === 0) {
            container.innerHTML = '<p>No schema information available</p>';
            return;
        }

        container.innerHTML = '';

        Object.entries(this.schema).forEach(([tableName, columns]) => {
            const tableCard = document.createElement('div');
            tableCard.className = 'card';
            
            const tableHeader = document.createElement('div');
            tableHeader.className = 'card-header';
            tableHeader.innerHTML = `<h3 class="card-title">${tableName}</h3>`;
            tableCard.appendChild(tableHeader);

            const table = document.createElement('table');
            table.className = 'data-table';
            
            const thead = document.createElement('thead');
            const headerRow = document.createElement('tr');
            ['Column', 'Type', 'Nullable'].forEach(header => {
                const th = document.createElement('th');
                th.textContent = header;
                headerRow.appendChild(th);
            });
            thead.appendChild(headerRow);
            table.appendChild(thead);

            const tbody = document.createElement('tbody');
            columns.forEach(column => {
                const row = document.createElement('tr');
                [column.name, column.type, column.nullable ? 'Yes' : 'No'].forEach(cellData => {
                    const td = document.createElement('td');
                    td.textContent = cellData;
                    row.appendChild(td);
                });
                tbody.appendChild(row);
            });
            table.appendChild(tbody);

            tableCard.appendChild(table);
            container.appendChild(tableCard);
        });
    }

    async handleFileUpload(file) {
        const dataType = document.getElementById('upload-data-type').value;
        
        const formData = new FormData();
        formData.append('file', file);
        formData.append('platform', 'manual_upload');
        
        if (dataType === 'campaign-data') {
            formData.append('dataType', 'performance');
        }

        try {
            this.showUploadProgress();

            const response = await fetch(`${this.baseURL}/api/v1/data-upload/${dataType}`, {
                method: 'POST',
                body: formData
            });

            const result = await response.json();
            this.displayUploadResults(result);

        } catch (error) {
            console.error('Upload error:', error);
            this.showError('Failed to upload file');
        } finally {
            this.hideUploadProgress();
        }
    }

    displayUploadResults(result) {
        const container = document.getElementById('upload-results');
        const summary = document.getElementById('upload-summary');
        
        if (result.success) {
            summary.innerHTML = `
                <div class="success-message">
                    <h4>Upload Successful</h4>
                    <p>Records processed: ${result.data.recordsProcessed}</p>
                    <p>Records skipped: ${result.data.recordsSkipped}</p>
                    ${result.data.errors.length > 0 ? `<p>Errors: ${result.data.errors.length}</p>` : ''}
                </div>
            `;
        } else {
            summary.innerHTML = `
                <div class="error-message">
                    <h4>Upload Failed</h4>
                    <p>${result.details}</p>
                </div>
            `;
        }
        
        container.classList.remove('hidden');
    }

    async generateInsights() {
        const container = document.getElementById('insights-display');
        const loading = document.getElementById('insights-loading');
        
        try {
            loading.classList.remove('hidden');
            
            const response = await fetch(`${this.baseURL}/api/v1/analytics/insights/automated`);
            const result = await response.json();
            
            if (result.success) {
                this.renderInsightsList(result.data.insights, container);
            } else {
                this.showError('Failed to generate insights');
            }
            
        } catch (error) {
            console.error('Insights generation error:', error);
            this.showError('Failed to generate insights');
        } finally {
            loading.classList.add('hidden');
        }
    }

    renderInsightsList(insights, container) {
        if (!insights || insights.length === 0) {
            container.innerHTML = '<p>No insights generated. Ensure you have sufficient data.</p>';
            return;
        }

        container.innerHTML = insights.map(insight => `
            <div class="insight-item" style="background: white; border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 1rem; margin-bottom: 1rem;">
                <span class="insight-priority ${insight.priority}" style="display: inline-block; padding: 0.25rem 0.5rem; border-radius: 0.25rem; font-size: 0.75rem; font-weight: 600; text-transform: uppercase; margin-bottom: 0.5rem;">
                    ${insight.priority}
                </span>
                <h4 style="margin-bottom: 0.5rem; color: #1f2937;">${insight.title}</h4>
                <p style="color: #6b7280; margin-bottom: 0.5rem;">${insight.description}</p>
                ${insight.action ? `<p style="color: #374151;"><strong>Recommended Action:</strong> ${insight.action}</p>` : ''}
                ${insight.impact ? `<p style="color: #374151;"><strong>Impact:</strong> ${insight.impact}</p>` : ''}
            </div>
        `).join('');
    }

    // Utility methods
    clearQuery() {
        if (this.sqlEditor) {
            this.sqlEditor.setValue('');
        }
        this.currentQuery = '';
        document.getElementById('query-results').classList.add('hidden');
    }

    async exportQueryResults() {
        if (!this.currentQueryResult) {
            this.showError('No query results to export');
            return;
        }

        try {
            const response = await fetch(`${this.baseURL}/api/v1/analytics/sql/export`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    query: this.currentQuery,
                    parameters: {}
                })
            });

            if (response.ok) {
                const blob = await response.blob();
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `query_results_${Date.now()}.csv`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            } else {
                this.showError('Failed to export results');
            }

        } catch (error) {
            console.error('Export error:', error);
            this.showError('Failed to export results');
        }
    }

    switchResultsTab(tabName) {
        // Update tab buttons
        document.querySelectorAll('.results-tab').forEach(tab => {
            tab.classList.remove('active');
        });
        document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');

        // Show/hide content
        document.querySelectorAll('.results-content').forEach(content => {
            content.classList.add('hidden');
        });
        document.getElementById(`results-${tabName}`).classList.remove('hidden');
    }

    showLoading(type) {
        const loading = document.getElementById(`${type}-loading`);
        const content = document.getElementById(`${type}-content`);
        if (loading) loading.classList.remove('hidden');
        if (content) content.classList.add('hidden');
    }

    hideLoading(type) {
        const loading = document.getElementById(`${type}-loading`);
        const content = document.getElementById(`${type}-content`);
        if (loading) loading.classList.add('hidden');
        if (content) content.classList.remove('hidden');
    }

    showQueryLoading() {
        document.getElementById('execute-query').innerHTML = '<i class="fas fa-spinner fa-spin"></i> Running...';
        document.getElementById('execute-query').disabled = true;
    }

    showUploadProgress() {
        document.getElementById('upload-progress').classList.remove('hidden');
        document.getElementById('upload-zone').style.display = 'none';
    }

    hideUploadProgress() {
        document.getElementById('upload-progress').classList.add('hidden');
        document.getElementById('upload-zone').style.display = 'block';
        document.getElementById('execute-query').innerHTML = '<i class="fas fa-play"></i> Execute Query';
        document.getElementById('execute-query').disabled = false;
    }

    showError(message) {
        // Create toast notification or use existing error display
        console.error(message);
        alert(message); // Temporary - would implement proper toast notifications
    }

    formatCurrency(amount) {
        return new Intl.NumberFormat('en-US', {
            style: 'currency',
            currency: 'USD',
            minimumFractionDigits: 0,
            maximumFractionDigits: 0,
        }).format(amount);
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    new AdvancedAnalyticsPlatform();
});