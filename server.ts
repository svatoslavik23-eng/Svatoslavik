  app.get('/api/regions', (_req, res) => {
    res.json({
      national: {
        id: 'national',
        name: 'Міністерство енергетики України',
        website: 'https://mev.gov.ua',
        telegram: 'https://t.me/MinistryofEnergyUA',
      },
      regions: REGION_OPERATORS.map((item) => ({
        id: item.region,
        name: item.region,
        operators: [{
          id: item.operator,
          name: item.operator,
          website: '',
          telegram: null,
        }],
      })),
    });
  });
