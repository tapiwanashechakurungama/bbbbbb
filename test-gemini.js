// test-gemini.js - Quick test for Gemini API key
require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function testGemini() {
    const apiKey = process.env.GEMINI_API_KEY;
    
    console.log('Testing Gemini API Key...\n');
    console.log('API Key length:', apiKey ? apiKey.length : 0);
    console.log('First 15 chars:', apiKey ? apiKey.substring(0, 15) : 'NOT SET');
    console.log('Last 5 chars:', apiKey ? '...' + apiKey.substring(apiKey.length - 5) : 'NOT SET');
    
    try {
        const genAI = new GoogleGenerativeAI(apiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash-001" });
        
        console.log('\nSending test message...');
        const result = await model.generateContent("Hello, are you working?");
        const response = await result.response;
        const text = response.text();
        
        console.log('\n✅ SUCCESS! API Key is valid');
        console.log('Response:', text.substring(0, 100) + '...');
    } catch (error) {
        console.log('\n❌ FAILED:', error.message);
        
        if (error.message.includes('API key not valid')) {
            console.log('\n🔧 To fix:');
            console.log('1. Go to https://aistudio.google.com/app/apikey');
            console.log('2. Click "Create API Key"');
            console.log('3. Copy the ENTIRE key (starts with AIzaSy...)');
            console.log('4. Paste in .env file WITHOUT quotes:');
            console.log('   GEMINI_API_KEY=AIzaSy...your_key_here');
        }
    }
}

testGemini();
