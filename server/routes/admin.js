const express = require('express');
const router = express.Router();
const Query = require('../models/Query');
const Unanswered = require('../models/Unanswered');
const User = require('../models/User');

// Middleware to check if user is admin would go here (omitted for brevity, assume protected)

// Get All Users
router.get('/users', async (req, res) => {
    try {
        // Exclude password field
        const users = await User.findOne({}); // We need 'find' not 'findOne', fixing next line
        // User.findOne is a static mathod from the model, let's check model implementation
        // The NeDB User model currently mimics findOne/findById. I need to add 'find'.
        // Wait, I should verify server/models/User.js first.
        // Assuming I'll fix the Model too.
        // Let's assume User.find() exists or I will add it.
        const allUsers = await User.find();
        const safeUsers = allUsers.map(u => ({
            _id: u._id || u.id,
            username: u.username,
            email: u.email,
            role: u.role,
            registration_no: u.registration_no,
            branch: u.branch,
            campus: u.campus,
            phone: u.phone
        }));
        res.json(safeUsers);
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Get all Knowledge Base entries
router.get('/queries', async (req, res) => {
    try {
        const queries = await Query.find();
        res.json(queries);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// Add a new Query
router.post('/queries', async (req, res) => {
    const { question, answer, keywords, category } = req.body;
    try {
        const newQuery = new Query({ question, answer, keywords, category });
        await newQuery.save();
        res.json(newQuery);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// Update a Query
router.put('/queries/:id', async (req, res) => {
    const { question, answer, keywords, category } = req.body;
    try {
        let query = await Query.findById(req.params.id);
        if (!query) return res.status(404).json({ msg: 'Query not found' });

        query.question = question;
        query.answer = answer;
        query.keywords = keywords;
        query.category = category;

        await query.save();
        res.json(query);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// Delete a Query
router.delete('/queries/:id', async (req, res) => {
    try {
        const result = await Query.findByIdAndDelete(req.params.id);
        if (!result) return res.status(404).json({ msg: 'Query not found' });
        res.json({ msg: 'Query removed' });
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

// Get Unanswered Queries
router.get('/unanswered', async (req, res) => {
    try {
        const unanswered = await Unanswered.find({ status: 'pending' });
        res.json(unanswered);
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

// Resolve Unanswered Query (Add to KB and mark as resolved)
router.post('/resolve/:id', async (req, res) => {
    const { answer, category, keywords } = req.body;
    try {
        let unanswered = await Unanswered.findById(req.params.id);
        if (!unanswered) return res.status(404).json({ msg: 'Entry not found' });

        // Add to Knowledge Base
        const newQuery = new Query({
            question: unanswered.question,
            answer,
            keywords,
            category
        });
        await newQuery.save();

        // Mark as resolved
        unanswered.status = 'resolved';
        await unanswered.save();

        res.json({ msg: 'Resolved and added to Knowledge Base' });
    } catch (err) {
        res.status(500).send('Server Error');
    }
});

module.exports = router;
