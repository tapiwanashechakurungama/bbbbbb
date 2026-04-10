// list-models.js - List available Gemini models
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function listModels() {
    const apiKey = process.env.GEMINI_API_KEY;
    
    console.log('Checking available models...\n');
    console.log('API Key:', apiKey ? apiKey.substring(0, 15) + '...' : 'NOT SET');
    
    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        
        // Try to list models - this will show what's available
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        const data = await response.json();
        
        if (data.error) {
            console.log('\n❌ Error:', data.error.message);
            if (data.error.message.includes('API key not valid')) {
                console.log('\n🔧 Your API key is invalid. Get a new one from:');
                console.log('https://aistudio.google.com/app/apikey');
            }
        } else {
            console.log('\n✅ Available models:');
            const geminiModels = data.models?.filter(m => m.name.includes('gemini')) || [];
            geminiModels.forEach(m => {
                console.log(`- ${m.name}`);
                console.log(`  Supported methods: ${m.supportedGenerationMethods?.join(', ')}`);
            });
        }
    } catch (error) {
        console.log('\n❌ Error:', error.message);
    }
}

listModels();
