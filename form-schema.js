/* Shared form, Excel template and import/export definitions. Legacy cell keys remain stable. */
window.EMISSION_SCHEMA={
 "groups": [
  [
   "TEST IDENTIFICATION",
   [
    [
     "cells.C5",
     "Unique test ID",
     "text"
    ],
    [
     "cells.C6",
     "Date",
     "date"
    ],
    [
     "cells.C7",
     "Start time",
     "text"
    ],
    [
     "cells.C8",
     "Location",
     "text"
    ],
    [
     "cells.C9",
     "Laboratory",
     "text"
    ],
    [
     "cells.C10",
     "Purpose",
     "text"
    ],
    [
     "cells.C11",
     "Remarks",
     "text"
    ]
   ]
  ],
  [
   "VEHICLE IDENTIFICATION",
   [
    [
     "cells.C14",
     "Manufacturer",
     "text"
    ],
    [
     "cells.C15",
     "Commercial Name",
     "text"
    ],
    [
     "cells.vehicleType",
     "Type",
     "text"
    ],
    [
     "cells.vehicleVariant",
     "Variant",
     "text"
    ],
    [
     "cells.vehicleVersion",
     "Version",
     "text"
    ],
    [
     "cells.C16",
     "Legacy Variant / Version",
     "computed"
    ],
    [
     "cells.C17",
     "VIN",
     "text"
    ],
    [
     "cells.C18",
     "Model year",
     "text"
    ],
    [
     "cells.C19",
     "Odometer (km)",
     "text"
    ],
    [
     "cells.C20",
     "License plate",
     "text"
    ],
    [
     "cells.C21",
     "Vehicle Category",
     "select",
     "M1|M2|M3|N1|N2|N3"
    ]
   ]
  ],
  [
   "TECHNICAL SPECIFICATIONS",
   [
    [
     "cells.C24",
     "Engine Code",
     "text"
    ],
    [
     "cells.C25",
     "Engine designation",
     "text"
    ],
    [
     "cells.C26",
     "Powertrain",
     "select",
     "Gasoline|Plug-in Hybrid (PHEV)|Hybrid (HEV)"
    ],
    [
     "cells.C27",
     "Displacement (cm³)",
     "text"
    ],
    [
     "cells.C28",
     "Power (kW)",
     "text"
    ],
    [
     "cells.C29",
     "Torque (Nm)",
     "text"
    ],
    [
     "cells.C30",
     "Transmission",
     "text"
    ],
    [
     "cells.C31",
     "Drive type",
     "select",
     "FWD|RWD|4WD|AWD"
    ],
    [
     "cells.C32",
     "Catalyst ID",
     "text"
    ],
    [
     "cells.C33",
     "Catalyst type",
     "text"
    ],
    [
     "cells.C34",
     "Catalyst mileage (km)",
     "text"
    ],
    [
     "cells.C35",
     "Oxygen sensor",
     "text"
    ],
    [
     "cells.C36",
     "GPF / DPF",
     "text"
    ],
    [
     "cells.C37",
     "EGR configuration",
     "text"
    ],
    [
     "cells.C38",
     "Hardware notes",
     "text"
    ]
   ]
  ],
  [
   "ECU AND CALIBRATION",
   [
    [
     "cells.C41",
     "Calibration version",
     "text"
    ],
    [
     "cells.C42",
     "ECU part number",
     "text"
    ],
    [
     "cells.C43",
     "Calibration changes",
     "text"
    ]
   ]
  ],
  [
   "PREPARATION",
   [
    [
     "cells.C46",
     "Services performed",
     "text"
    ],
    [
     "cells.C47",
     "Preconditioning",
     "text"
    ],
    [
     "cells.C48",
     "Soak duration (h)",
     "text"
    ],
    [
     "cells.C49",
     "Tire pressures (kPa)",
     "text"
    ],
    [
     "cells.C50",
     "Tire size",
     "text"
    ],
    [
     "cells.C51",
     "Fuel level (%)",
     "text"
    ],
    [
     "cells.C52",
     "Battery SOC (%)",
     "text"
    ],
    [
     "cells.C53",
     "Initial coolant temperature (°C)",
     "text"
    ],
    [
     "cells.C54",
     "Initial oil temperature (°C)",
     "text"
    ]
   ]
  ],
  [
   "ENVIRONMENT",
   [
    [
     "cells.C57",
     "Ambient Air  (phase I) (°C)",
     "text"
    ],
    [
     "cells.C58",
     "Ambient Air  (phaseII) (°C)",
     "text"
    ],
    [
     "cells.C59",
     "Absolute Humidity (Phase I) (g/kg)",
     "text"
    ],
    [
     "cells.C60",
     "Absolute Humidity (Phase II) (g/kg)",
     "text"
    ],
    [
     "cells.C61",
     "Barometric Pressure(phase I) (kPa)",
     "text"
    ],
    [
     "cells.C62",
     "Barometric Pressure(phase II) (kPa)",
     "text"
    ]
   ]
  ],
  [
   "FUEL AND FLUIDS",
   [
    [
     "cells.C65",
     "Fuel batch",
     "text"
    ],
    [
     "cells.C66",
     "Density (kg/L)",
     "text"
    ],
    [
     "cells.C67",
     "Engine oil",
     "text"
    ]
   ]
  ],
  [
   "TEST EQUIPMENT",
   [
    [
     "cells.C70",
     "CVS Volume(phase I)",
     "text"
    ],
    [
     "cells.C71",
     "CVS Volume(phase II)",
     "text"
    ],
    [
     "cells.C72",
     "Average CVS Temperature (phase I)",
     "text"
    ],
    [
     "cells.C73",
     "Average CVS Temperature (phase II)",
     "text"
    ],
    [
     "cells.C74",
     "Average CVS Pressure (phase I)",
     "text"
    ],
    [
     "cells.C75",
     "Average CVS Pressure (phase II)",
     "text"
    ],
    [
     "cells.C76",
     "NOx Correction Factor (phase I)",
     "text"
    ],
    [
     "cells.C77",
     "NOx Correction Factor (phase II)",
     "text"
    ],
    [
     "cells.C78",
     "Dilution Factor (phase I)",
     "text"
    ],
    [
     "cells.C79",
     "Dilution Factor (phase II)",
     "text"
    ]
   ]
  ],
  [
   "DRIVING CYCLE",
   [
    [
     "cells.C82",
     "Cycle",
     "select",
     "NEDC|WLTC|R83 Type I|Other"
    ],
    [
     "cells.C83",
     "Distance (phase I) (km)",
     "text"
    ],
    [
     "cells.C84",
     "Distance (phase II) (km)",
     "text"
    ],
    [
     "cells.C85",
     "Idle speed (rpm)",
     "text"
    ]
   ]
  ],
  [
   "EXECUTION CONDITIONS",
   [
    [
     "cells.C88",
     "Driver",
     "text"
    ],
    [
     "cells.C89",
     "Driving mode",
     "select",
     "Normal|Eco|Sport|Comfort|Custom"
    ],
    [
     "cells.C90",
     "Refrence mass (kg)",
     "text"
    ],
    [
     "cells.C91",
     "Payload (kg)",
     "text"
    ],
    [
     "cells.C92",
     "Equivalent inertia (kg)",
     "text"
    ],
    [
     "cells.C93",
     "Road load F0 (N)",
     "text"
    ],
    [
     "cells.C94",
     "Road load F1 (N/(km/h))",
     "text"
    ],
    [
     "cells.C95",
     "Road load F2 (N/(km/h)²)",
     "text"
    ],
    [
     "cells.C96",
     "A/C and auxiliaries",
     "text"
    ]
   ]
  ],
  [
   "RAW EMISSION RESULTS",
   [
    [
     "cells.C99",
     "CO · PHASE I",
     "text"
    ],
    [
     "cells.D99",
     "CO · PHASE II"
    ],
    [
     "cells.E99",
     "CO · COMBINED"
    ],
    [
     "cells.C100",
     "THC · PHASE I",
     "text"
    ],
    [
     "cells.D100",
     "THC · PHASE II"
    ],
    [
     "cells.E100",
     "THC · COMBINED"
    ],
    [
     "cells.C101",
     "NMHC · PHASE I",
     "text"
    ],
    [
     "cells.D101",
     "NMHC · PHASE II"
    ],
    [
     "cells.E101",
     "NMHC · COMBINED"
    ],
    [
     "cells.C102",
     "NOx · PHASE I",
     "text"
    ],
    [
     "cells.D102",
     "NOx · PHASE II"
    ],
    [
     "cells.E102",
     "NOx · COMBINED"
    ],
    [
     "cells.C103",
     "CO2 · PHASE I",
     "text"
    ],
    [
     "cells.D103",
     "CO2 · PHASE II"
    ],
    [
     "cells.E103",
     "CO2 · COMBINED"
    ],
    [
     "cells.C104",
     "PM · PHASE I",
     "text"
    ],
    [
     "cells.D104",
     "PM · PHASE II"
    ],
    [
     "cells.E104",
     "PM · COMBINED"
    ],
    [
     "cells.C105",
     "PN · PHASE I",
     "text"
    ],
    [
     "cells.D105",
     "PN · PHASE II"
    ],
    [
     "cells.E105",
     "PN · COMBINED"
    ],
    [
     "cells.C106",
     "CH4 · PHASE I",
     "text"
    ],
    [
     "cells.D106",
     "CH4 · PHASE II"
    ],
    [
     "cells.E106",
     "CH4 · COMBINED"
    ]
   ]
  ],
  [
   "FUEL AND ENERGY RESULTS",
   [
    [
     "cells.C109",
     "Fuel consumption (L/100 km) · PHASE I",
     "text"
    ],
    [
     "cells.D109",
     "Fuel consumption (L/100 km) · PHASE II"
    ],
    [
     "cells.E109",
     "Fuel consumption (L/100 km) · COMBINED"
    ],
    [
     "cells.C110",
     "Reported weighted CO₂ (g/km)",
     "text"
    ],
    [
     "cells.C111",
     "CO₂/Mass",
     "text"
    ]
   ]
  ],
  [
   "CYCLE EXECUTION QUALITY",
   [
    [
     "cells.C114",
     "Drivers violation (s)",
     "text"
    ],
    [
     "cells.C115",
     "Total Error Count",
     "text"
    ],
    [
     "cells.C116",
     "Total Error Count Within Violation Time Tolerance",
     "text"
    ],
    [
     "cells.C117",
     "Validity",
     "select",
     "Valid|Invalid|Pending Review"
    ],
    [
     "cells.C118",
     "Reason / validation notes",
     "text"
    ]
   ]
  ],
  [
   "CALCULATIONS AND LIMITS",
   [
    [
     "cells.C121",
     "Emission correction factor",
     "text"
    ],
    [
     "cells.C123",
     "CO",
     "text"
    ],
    [
     "cells.C124",
     "THC",
     "text"
    ],
    [
     "cells.C125",
     "NMHC",
     "text"
    ],
    [
     "cells.C126",
     "NOx",
     "text"
    ],
    [
     "cells.C127",
     "Legacy (stage unspecified): CO2 (HIGH LIMIT FOR G GRADE)",
     "computed"
    ],
    [
     "cells.C128",
     "Legacy (stage unspecified): CO2 (LOW LIMIT FOR G GRADE)",
     "computed"
    ],
    [
     "cells.C129",
     "Legacy (stage unspecified): CO2 (HIGH LIMIT FOR F GRADE)",
     "computed"
    ],
    [
     "cells.C130",
     "Legacy (stage unspecified): CO2 (LOW LIMIT FOR F GRADE)",
     "computed"
    ],
    [
     "cells.C131",
     "Legacy (stage unspecified): CO2 (HIGH LIMIT FOR E GRADE)",
     "computed"
    ],
    [
     "cells.C132",
     "Legacy (stage unspecified): CO2 (LOW LIMIT FOR E GRADE)",
     "computed"
    ],
    [
     "cells.C133",
     "Legacy (stage unspecified): Fuel Consumption Grade",
     "computed"
    ],
    [
     "cells.C134",
     "PM",
     "text"
    ],
    [
     "cells.C135",
     "PN",
     "text"
    ]
   ]
  ],
  [
   "CO2 GRADE CALCULATOR INPUTS",
   [
    [
     "cells.gradeVan",
     "Qualifying van allowance",
     "select",
     "Yes|No"
    ],
    [
     "cells.gradeAutomatic",
     "Qualifying automatic transmission allowance",
     "select",
     "Yes|No"
    ],
    [
     "cells.gradeAWD",
     "Qualifying permanent AWD allowance",
     "select",
     "Yes|No"
    ],
    [
     "cells.gradeTable2Rule",
     "M2 / N1 / N2 allowance rule",
     "select",
     "Single 5%|5% per case"
    ]
   ]
  ],
  [
   "CO2 GRADE LIMITS — STAGE 1",
   [
    [
     "cells.gradeStage1_0",
     "A upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_1",
     "B upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_2",
     "C upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_3",
     "D upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_4",
     "E upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_5",
     "F upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_6",
     "G upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage1_7",
     "G+ upper limit (g/km)",
     "computed"
    ]
   ]
  ],
  [
   "CO2 GRADE LIMITS — STAGE 2",
   [
    [
     "cells.gradeStage2_0",
     "A upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_1",
     "B upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_2",
     "C upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_3",
     "D upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_4",
     "E upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_5",
     "F upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_6",
     "G upper limit (g/km)",
     "computed"
    ],
    [
     "cells.gradeStage2_7",
     "G+ upper limit (g/km)",
     "computed"
    ]
   ]
  ],
  [
   "ISSUES AND ACTIONS",
   [
    [
     "cells.C138",
     "Probable cause",
     "text"
    ],
    [
     "cells.C139",
     "Corrective action",
     "text"
    ],
    [
     "cells.C140",
     "Responsible person",
     "text"
    ]
   ]
  ],
  [
   "DOCUMENTS",
   [
    [
     "cells.C143",
     "Laboratory report reference",
     "text"
    ],
    [
     "cells.C144",
     "Other document references",
     "text"
    ]
   ]
  ],
  [
   "FINAL APPROVAL",
   [
    [
     "cells.C147",
     "Operator",
     "text"
    ],
    [
     "cells.C148",
     "Approver",
     "text"
    ],
    [
     "cells.C149",
     "Approval date",
     "text"
    ],
    [
     "cells.C150",
     "Approval status",
     "select",
     "Draft|Pending|Approved|Rejected"
    ],
    [
     "cells.C151",
     "Final result",
     "select",
     "Pass|Fail|Not Assessed"
    ],
    [
     "cells.gradeCalculation",
     "Grade calculation",
     "computed"
    ],
    [
     "cells.C152",
     "Witness",
     "text"
    ],
    [
     "cells.C153",
     "Final notes",
     "text"
    ]
   ]
  ]
 ],
 "pollutants": [],
 "units": {}
};
