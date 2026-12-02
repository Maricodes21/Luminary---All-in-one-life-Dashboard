module.exports = ({ config }) => {
  const baseUrl = process.env.PAGES_BASE_PATH?.replace(/\/$/, '');
  if (!baseUrl) return config;

  return { ...config, experiments: { ...config.experiments, baseUrl } };
};
