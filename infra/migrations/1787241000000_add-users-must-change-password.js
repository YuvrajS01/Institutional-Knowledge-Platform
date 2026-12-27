/**
 * @file Marks accounts that still use a password someone else set for them.
 *
 * @type {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumn('users', {
    must_change_password: { type: 'boolean', notNull: true, default: false },
  });
};

/**
 * @type {import('node-pg-migrate').MigrationBuilder}
 */
exports.down = (pgm) => {
  pgm.dropColumn('users', 'must_change_password');
};
