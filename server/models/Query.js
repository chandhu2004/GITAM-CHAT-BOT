const Datastore = require('nedb-promises');
const path = require('path');

const db = Datastore.create({ filename: path.join(__dirname, '../data/queries.db'), autoload: true });

// Wrapper to mimic Mongoose
const Query = {
    find: async (q = {}) => db.find(q),
    findById: async (id) => db.findOne({ _id: id }),
    findByIdAndDelete: async (id) => db.remove({ _id: id }, {}),

    // Custom constructor for 'new Query({...})' behavior
    prototype: class {
        constructor(data) {
            this.data = data;
        }
        async save() {
            const newDoc = await db.insert(this.data);
            Object.assign(this, newDoc); // Update this object with _id
            return newDoc;
        }
    }
};

// Allow `new Query(...)` syntax by exporting a class that attempts to look like the Mongoose model
class QueryModel {
    constructor(data) {
        this.question = data.question;
        this.answer = data.answer;
        this.keywords = data.keywords;
        this.category = data.category;
    }

    async save() {
        // Find if update or insert - for simplicity assume insert for new objects
        const doc = {
            question: this.question,
            answer: this.answer,
            keywords: this.keywords,
            category: this.category,
            created_at: new Date()
        };
        if (this._id) {
            await db.update({ _id: this._id }, { $set: doc });
            return this;
        } else {
            const newDoc = await db.insert(doc);
            this._id = newDoc._id;
            return this;
        }
    }

    static async find() { return db.find({}); }
    static async findById(id) {
        const doc = await db.findOne({ _id: id });
        if (doc) {
            const m = new QueryModel(doc);
            m._id = doc._id;
            return m;
        }
        return null;
    }
    static async findByIdAndDelete(id) { return db.remove({ _id: id }); }
}


module.exports = QueryModel;
