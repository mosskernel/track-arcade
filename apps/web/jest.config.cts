module.exports = {
    displayName: 'web',
    testEnvironment: 'jsdom',
    testEnvironmentOptions: {
        customExportConditions: ['node', 'require', 'default'],
    },
    transform: {
        '^.+\\.[tj]sx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.spec.json' }],
    },
    moduleNameMapper: {
        '\\.css$': '<rootDir>/test/style-mock.cjs',
        '^@track-arcade/contracts$': '<rootDir>/../../libs/contracts/src/index.ts',
    },
    modulePathIgnorePatterns: ['<rootDir>/../../dist/', 'out-tsc/'],
    moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx'],
    coverageDirectory: '../../coverage/apps/web',
    testMatch: ['**/?(*.)+(spec|test).?([mc])[jt]s?(x)'],
    setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
};
