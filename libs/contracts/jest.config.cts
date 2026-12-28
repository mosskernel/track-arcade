module.exports = {
    displayName: 'contracts',
    testEnvironment: 'node',
    transform: {
        '^.+\\.[tj]s$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
    },
    moduleNameMapper: {
        '^@track-arcade/contracts$': '<rootDir>/../../libs/contracts/src/index.ts',
    },
    modulePathIgnorePatterns: ['<rootDir>/../../dist/', 'out-tsc/'],
    moduleFileExtensions: ['ts', 'js', 'html'],
    coverageDirectory: '../../coverage/libs/contracts',
    testMatch: ['<rootDir>/src/**/*.spec.ts'],
};
