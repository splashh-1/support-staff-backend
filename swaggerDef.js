const swaggerJsDoc = require('swagger-jsdoc');

const swaggerOptions = {
    swaggerDefinition: {
        openapi: '3.0.0',
        info: {
            title: 'Advanced Ticket Dashboard API',
            version: '1.0.0',
            description: 'Includes agent specialties, smart routing, and admin dashboard analytics.',
        },
        components: {
            securitySchemes: {
                bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
            }
        },
        security: [{ bearerAuth: [] }],
        paths: {
            '/api/register': {
                post: {
                    summary: 'Register user', tags: ['Auth'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { username: { type: 'string' }, password: { type: 'string' }, role: { type: 'string', example: 'agent' } } } } } },
                    responses: { '201': { description: 'Registered' } }
                }
            },
            '/api/login': {
                post: {
                    summary: 'Login', tags: ['Auth'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { username: { type: 'string' }, password: { type: 'string' } } } } } },
                    responses: { '200': { description: 'Login successful' } }
                }
            },
            '/api/agent/status': {
                put: {
                    summary: 'Toggle Online Status (Agent Only)', tags: ['Agent Configuration'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { isOnline: { type: 'boolean', example: true } } } } } },
                    responses: { '200': { description: 'Status updated' } }
                }
            },
            '/api/agent/specialties': {
                post: {
                    summary: 'Set Specialties (Agent Only)', tags: ['Agent Configuration'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { specialties: { type: 'array', items: { type: 'string' }, example: ['Water', 'Electrical'] } } } } } },
                    responses: { '200': { description: 'Specialties updated' } }
                }
            },
            '/api/complaints': {
                post: {
                    summary: 'File ticket with Category', tags: ['Tickets'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { category: { type: 'string', example: 'Water' }, title: { type: 'string' }, description: { type: 'string' } } } } } },
                    responses: { '201': { description: 'Filed successfully' } }
                },
                get: {
                    summary: 'View tickets', tags: ['Tickets'],
                    responses: { '200': { description: 'List of tickets' } }
                }
            },
            '/api/dashboard/agents': {
                get: {
                    summary: 'Agent Performance Analytics (Admin Only)', tags: ['Admin Dashboard'],
                    responses: { '200': { description: 'Agent stats' } }
                }
            },
            '/api/dashboard/tickets': {
                get: {
                    summary: 'Ticket Breakdown by Category (Admin Only)', tags: ['Admin Dashboard'],
                    responses: { '200': { description: 'Ticket stats' } }
                }
            },
            '/api/settings/auto-assign': {
                put: {
                    summary: 'Toggle Auto-Assign (Admin Only)', tags: ['Admin Settings'],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { isEnabled: { type: 'boolean', example: false } } } } } },
                    responses: { '200': { description: 'Setting updated' } }
                }
            },
            '/api/complaints/{id}/assign': {
                put: {
                    summary: 'Manual Assign (Admin Only)', tags: ['Admin Settings'],
                    parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { agentId: { type: 'integer', example: 2 } } } } } },
                    responses: { '200': { description: 'Assigned' } }
                }
            },
            '/api/complaints/{id}/transfer': {
                put: {
                    summary: 'Transfer to Admin Queue (Agent Only)', tags: ['Tickets'],
                    parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }],
                    responses: { '200': { description: 'Transferred' } }
                }
            },
            '/api/complaints/{id}/resolve': {
                put: {
                    summary: 'Resolve issue', tags: ['Tickets'],
                    parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'integer' } }],
                    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { resolutionNote: { type: 'string' } } } } } },
                    responses: { '200': { description: 'Resolved' } }
                }
            }
        }
    },
    apis: [], 
};

module.exports = swaggerJsDoc(swaggerOptions);