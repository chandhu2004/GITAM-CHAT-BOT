const Datastore = require('nedb-promises');
const path = require('path');

// Create/Load database from a file
const db = Datastore.create({ filename: path.join(__dirname, '../data/users.db'), autoload: true });

class User {
    constructor(data) {
        this.data = data;
    }

    static async findOne(query) {
        const user = await db.findOne(query);
        return user ? new User(user) : null;
    }

    static async findById(id) {
        const user = await db.findOne({ _id: id });
        return user ? new User(user) : null;
    }

    static async find(query = {}) {
        const users = await db.find(query);
        return users.map(user => new User(user));
    }

    async save() {
        if (this.data._id) {
            await db.update({ _id: this.data._id }, this.data);
        } else {
            const newUser = await db.insert(this.data);
            this.data = newUser;
        }
        return this;
    }

    // Getters to mimic Mongoose document
    get id() { return this.data._id; }
    get _id() { return this.data._id; }
    get role() { return this.data.role; }
    get password() { return this.data.password; }
    get email() { return this.data.email; }
    get username() { return this.data.username; }
    get registration_no() { return this.data.registration_no; }
    get branch() { return this.data.branch; }
    get campus() { return this.data.campus; }
    get phone() { return this.data.phone; }
}

module.exports = User;
