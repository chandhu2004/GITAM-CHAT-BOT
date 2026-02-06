const Datastore = require('nedb-promises');
const path = require('path');

const db = Datastore.create({ filename: path.join(__dirname, '../data/unanswered.db'), autoload: true });

class Unanswered {
    constructor(data) {
        this.question = data.question;
        this.askedBy = data.askedBy;
        this.status = data.status || 'pending';
        this.date = data.date || new Date();
        if (data._id) this._id = data._id;
    }

    async save() {
        const doc = {
            question: this.question,
            askedBy: this.askedBy,
            status: this.status,
            date: this.date
        };

        if (this._id) {
            await db.update({ _id: this._id }, { $set: doc });
        } else {
            const newDoc = await db.insert(doc);
            this._id = newDoc._id;
        }
        return this;
    }

    static async find(query) { return db.find(query); }
    static async findById(id) {
        const doc = await db.findOne({ _id: id });
        return doc ? new Unanswered(doc) : null;
    }
}

module.exports = Unanswered;
