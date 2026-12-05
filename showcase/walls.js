window.CNT_WALLS = {
  "cohort": {
    "runs": 397,
    "papers": 97,
    "groupedRows": 177,
    "byClass": {
      "MWCNT": {
        "runs": 274,
        "papers": 66
      },
      "SWCNT": {
        "runs": 123,
        "papers": 37
      }
    }
  },
  "funnel": [
    {
      "label": "Audited extraction records",
      "runs": 1718,
      "papers": 276
    },
    {
      "label": "Single experimental runs",
      "runs": 1323,
      "papers": 219
    },
    {
      "label": "Explicit SWCNT or MWCNT label",
      "runs": 627,
      "papers": 131
    },
    {
      "label": "Stage name contains ‘growth’ (case-insensitive)",
      "runs": 448,
      "papers": 113
    },
    {
      "label": "One distinct numeric growth-temperature setpoint",
      "runs": 404,
      "papers": 100
    },
    {
      "label": "Carbon source and active-metal entry present",
      "runs": 397,
      "papers": 97
    }
  ],
  "models": {
    "temperature": {
      "label": "Temperature only",
      "balancedAccuracy": 0.6871598109571222,
      "recallSWCNT": 0.6652291105121297,
      "recallMWCNT": 0.7090905114021135,
      "confusion": {
        "SWCNT": {
          "SWCNT": 102,
          "MWCNT": 21
        },
        "MWCNT": {
          "SWCNT": 88,
          "MWCNT": 186
        }
      }
    },
    "full": {
      "label": "Temperature + feedstock + metals",
      "balancedAccuracy": 0.7596444645934606,
      "recallSWCNT": 0.7876010781671163,
      "recallMWCNT": 0.7316878510198045,
      "confusion": {
        "SWCNT": {
          "SWCNT": 103,
          "MWCNT": 20
        },
        "MWCNT": {
          "SWCNT": 51,
          "MWCNT": 223
        }
      }
    }
  },
  "cases": [
    {
      "paper": "Cheung, Hafner and Lieber",
      "year": 2000,
      "paperGroup": "P_1797e1f4534913ae",
      "url": "https://doi.org/10.1073/pnas.050498597",
      "figureUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC18098/#F2",
      "sharedConditions": "800 °C, ethylene and iron on silicon AFM tips",
      "experiments": [
        {
          "actual": "MWCNT",
          "condition": "Electrodeposited iron with ethylene at 10 sccm",
          "locator": "Methods and Fig. 2b (TEM)",
          "temperature": {
            "prediction": "MWCNT",
            "score": 0.3995476150330034
          },
          "full": {
            "prediction": "MWCNT",
            "score": 0.30994732895419097
          }
        },
        {
          "actual": "SWCNT",
          "condition": "Colloidal iron oxide with ethylene at 2 sccm",
          "locator": "Methods and Fig. 2d (TEM)",
          "temperature": {
            "prediction": "MWCNT",
            "score": 0.3995476150330034
          },
          "full": {
            "prediction": "MWCNT",
            "score": 0.30994732895419097
          }
        }
      ]
    },
    {
      "paper": "Lee et al.",
      "year": 2019,
      "paperGroup": "P_f53dacacc59f769e",
      "url": "https://doi.org/10.1038/s41467-019-10998-0",
      "figureUrl": "https://pmc.ncbi.nlm.nih.gov/articles/PMC6609687/#Fig2",
      "sharedConditions": "1200 °C, methane, ferrocene-derived iron and hydrogen at 1200 sccm. Each fibre is labelled by its predominant nanotube wall type.",
      "experiments": [
        {
          "actual": "SWCNT",
          "condition": "Methane at 50 sccm, sulfur-to-iron atomic ratio of 1.22",
          "locator": "Table 1, Fig. 2a (Raman and TEM inset)",
          "temperature": {
            "prediction": "SWCNT",
            "score": 0.9555297986860176
          },
          "full": {
            "prediction": "SWCNT",
            "score": 0.9926882078988861
          }
        },
        {
          "actual": "MWCNT",
          "condition": "Methane at 90 sccm, sulfur-to-iron atomic ratio of 10.13",
          "locator": "Table 1, Fig. 2c (Raman and TEM inset)",
          "temperature": {
            "prediction": "SWCNT",
            "score": 0.9555297986860176
          },
          "full": {
            "prediction": "SWCNT",
            "score": 0.9926882078988861
          }
        }
      ]
    }
  ]
};
