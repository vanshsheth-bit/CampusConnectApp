import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import api from '../utils/api';

interface CollegeYearFilterProps {
  value: { collegeId: number|null, year: string|null };
  onChange: (val: { collegeId: number|null, year: string|null }) => void;
  personalCollegeId: number|null;
  personalYear: string|null;
}

const ALL_YEARS = ['All', '1st', '2nd', '3rd', '4th', '5th'];

const CollegeYearFilter: React.FC<CollegeYearFilterProps> = ({ value, onChange, personalCollegeId, personalYear }) => {
  const [colleges, setColleges] = useState<{ id: number; name: string }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.get('/users/colleges/').then(res => {
      setColleges(res.data || []);
    }).finally(() => setLoading(false));
  }, []);

  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={styles.label}>College</Text>
      {loading ? (
        <ActivityIndicator />
      ) : (
        <View style={styles.chipContainer}>
          {colleges.map(college => (
            <TouchableOpacity
              key={college.id}
              style={[styles.chip, value.collegeId === college.id ? styles.chipActive : null]}
              onPress={() => onChange({ ...value, collegeId: college.id })}
            >
              <Text style={[styles.chipText, value.collegeId === college.id ? styles.chipTextActive : null]}>{college.name}</Text>
              {value.collegeId === college.id && <Feather name="check" size={16} color="#fff" style={{ marginLeft: 4 }} />}
            </TouchableOpacity>
          ))}
        </View>
      )}
      <TouchableOpacity
        style={[styles.chip, value.collegeId === personalCollegeId ? styles.chipActive : null]}
        onPress={() => onChange({ ...value, collegeId: personalCollegeId })}
      >
        <Text style={[styles.chipText, value.collegeId === personalCollegeId ? styles.chipTextActive : null]}>My College (Default)</Text>
        {value.collegeId === personalCollegeId && <Feather name="check" size={16} color="#fff" style={{ marginLeft: 4 }} />}
      </TouchableOpacity>

      <Text style={[styles.label, { marginTop: 16 }]}>Year</Text>
      <View style={styles.chipContainer}>
        {ALL_YEARS.map(y => (
          <TouchableOpacity
            key={y}
            style={[styles.chip, value.year === y || (y === 'All' && !value.year) ? styles.chipActive : null]}
            onPress={() => onChange({ ...value, year: y === 'All' ? null : y })}
          >
            <Text style={[styles.chipText, value.year === y || (y === 'All' && !value.year) ? styles.chipTextActive : null]}>{y}</Text>
            {(value.year === y || (y === 'All' && !value.year)) && <Feather name="check" size={16} color="#fff" style={{ marginLeft: 4 }} />}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  label: { fontWeight: '600', marginBottom: 6, fontSize: 15 },
  chipContainer: { flexDirection: 'row', flexWrap: 'wrap', marginBottom: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#e5e7eb', borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, marginRight: 8, marginBottom: 8 },
  chipActive: { backgroundColor: '#4f46e5' },
  chipText: { color: '#1a1a2e', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
});

export default CollegeYearFilter;
